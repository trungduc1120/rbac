const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Role = require("../models/Role");
const { authenticate, requirePermission } = require("../middleware/auth");
const { loadUser, loadRole } = require("../middleware/loaders");
const { missingPermissions, isLastSuperAdmin } = require("../utils/rbac");
const {
  fail, detail, notAllowedFields, isObjectId, parsePaging, parseSort,
  escapeRegex, pageMeta, userView, roleSummary,
} = require("../utils/http");

const router = express.Router();
router.use(authenticate);

const PASSWORD_RE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

// Chuyển lỗi validateSync() của Mongoose thành details[]
const schemaDetails = (err) =>
  err ? Object.values(err.errors).map((e) => detail(e.path, e.kind === "required" ? "REQUIRED" : "INVALID_VALUE", e.message)) : [];

const validationFail = (res, details) => fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);

// ---------- U1: GET /users ----------
router.get("/", requirePermission("users:read"), async (req, res) => {
  const q = req.query;
  const details = [];
  const { page, limit } = parsePaging(q, details);
  const sort = parseSort(typeof q.sort === "string" ? q.sort : q.sort === undefined ? "-createdAt" : "?", ["fullName", "email", "createdAt", "lastLoginAt"], details);
  if (q.status !== undefined && !["active", "locked"].includes(q.status))
    details.push(detail("status", "INVALID_VALUE", "status phải là active hoặc locked."));
  if (q.roleId !== undefined && !isObjectId(q.roleId)) details.push(detail("roleId", "INVALID_VALUE", "roleId phải là ObjectId hợp lệ."));
  if (q.q !== undefined && (typeof q.q !== "string" || q.q.trim().length < 2))
    details.push(detail("q", "TOO_SHORT", "q phải có tối thiểu 2 ký tự."));
  if (details.length) return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);

  const filter = { status: q.status || { $ne: "deleted" } };
  if (q.roleId) filter.roles = q.roleId;
  if (q.q) {
    const re = { $regex: escapeRegex(q.q.trim()), $options: "i" };
    filter.$or = [{ fullName: re }, { email: re }];
  }

  const [items, totalItems] = await Promise.all([
    User.find(filter).sort({ ...(Object.keys(sort).length ? sort : { createdAt: -1 }), _id: 1 }).skip((page - 1) * limit).limit(limit).populate("roles"),
    User.countDocuments(filter),
  ]);
  res.json({ data: items.map(userView), meta: pageMeta(page, limit, totalItems) });
});

// ---------- U2: POST /users ----------
router.post("/", requirePermission("users:create"), async (req, res) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const details = notAllowedFields(body, ["email", "fullName", "phone", "password", "roleIds"]);

  if (typeof body.password !== "string" || !body.password)
    details.push(detail("password", "REQUIRED", "Mật khẩu không được để trống."));
  else if (!PASSWORD_RE.test(body.password))
    details.push(detail("password", "WEAK_PASSWORD", "Mật khẩu tối thiểu 8 ký tự, có chữ hoa, chữ số và ký tự đặc biệt."));

  if (body.roleIds !== undefined && (!Array.isArray(body.roleIds) || !body.roleIds.every(isObjectId)))
    details.push(detail("roleIds", "INVALID_TYPE", "roleIds phải là mảng ObjectId hợp lệ."));

  // Kiểm tra các trường theo schema (email, fullName, phone) cùng lúc với các lỗi trên
  const draft = new User({ email: body.email, fullName: body.fullName, phone: body.phone ?? null, passwordHash: "x" });
  details.push(...schemaDetails(draft.validateSync()));
  if (details.length) return validationFail(res, details);

  let roles;
  const roleIds = [...new Set(body.roleIds || [])];
  if (roleIds.length) {
    if (!req.permissions.has("roles:assign"))
      return fail(res, 403, "FORBIDDEN", "Gán role khi tạo người dùng cần quyền roles:assign.");
    roles = await Role.find({ _id: { $in: roleIds } });
    if (roles.length !== roleIds.length) return fail(res, 400, "ROLE_NOT_FOUND", "Có role không tồn tại trong roleIds.");
    const missing = missingPermissions(roles.flatMap((r) => r.permissions), req.permissions);
    if (missing.length)
      return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể gán role vượt quyền của bạn (thiếu: ${missing.join(", ")}).`);
  } else {
    roles = await Role.find({ code: "member" });
  }

  const email = draft.email; // đã trim + lowercase
  if (await User.exists({ email })) return fail(res, 409, "EMAIL_ALREADY_EXISTS", "Email đã được sử dụng.");

  const user = await User.create({
    email,
    fullName: body.fullName,
    phone: body.phone ?? null,
    passwordHash: await bcrypt.hash(body.password, 10),
    roles: roles.map((r) => r._id),
  });
  await user.populate("roles");
  res.status(201).location(`${req.baseUrl}/${user._id}`).json(userView(user));
});

// ---------- U3: GET /users/:userId ----------
router.get("/:userId", requirePermission("users:read"), loadUser, (req, res) => res.json(userView(req.target)));

// ---------- U4: PATCH /users/:userId ----------
router.patch("/:userId", requirePermission("users:update"), loadUser, async (req, res) => {
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  const user = req.target;
  const details = notAllowedFields(body, ["fullName", "phone", "email", "status"]);
  if ("status" in body && !["active", "locked"].includes(body.status))
    details.push(detail("status", "INVALID_VALUE", "status chỉ nhận active hoặc locked."));
  if (Object.keys(body).length === 0) details.push(detail("body", "EMPTY", "Cần gửi ít nhất một trường để cập nhật."));
  if (details.length) return validationFail(res, details);

  for (const k of ["fullName", "phone", "email", "status"]) if (k in body) user[k] = body[k];
  const schemaErr = user.validateSync();
  if (schemaErr) return validationFail(res, schemaDetails(schemaErr));

  if (body.status === "locked" && user.status === "locked" && req.target.isModified("status")) {
    if (String(user._id) === String(req.user._id))
      return fail(res, 403, "SELF_ACTION_FORBIDDEN", "Bạn không thể tự khóa tài khoản của mình.");
    if (await isLastSuperAdmin(user)) return fail(res, 409, "LAST_SUPER_ADMIN", "Không thể khóa super-admin active cuối cùng.");
  }
  if ("email" in body && user.isModified("email") && (await User.exists({ email: user.email, _id: { $ne: user._id } })))
    return fail(res, 409, "EMAIL_ALREADY_EXISTS", "Email đã được sử dụng.");

  await user.save();
  await user.populate("roles");
  res.json(userView(user));
});

// ---------- U5: DELETE /users/:userId (xóa mềm) ----------
router.delete("/:userId", requirePermission("users:delete"), loadUser, async (req, res) => {
  const user = req.target;
  if (String(user._id) === String(req.user._id))
    return fail(res, 403, "SELF_ACTION_FORBIDDEN", "Bạn không thể tự xóa tài khoản của mình.");
  if (await isLastSuperAdmin(user)) return fail(res, 409, "LAST_SUPER_ADMIN", "Không thể xóa super-admin active cuối cùng.");
  user.status = "deleted";
  await user.save();
  res.status(204).end();
});

// ---------- UR1: GET /users/:userId/roles ----------
router.get("/:userId/roles", requirePermission("users:read"), loadUser, (req, res) => {
  const data = req.target.roles.filter((r) => r && r.code).map(roleSummary);
  res.json({ data, meta: { totalItems: data.length } });
});

// ---------- UR2: PUT /users/:userId/roles/:roleId (idempotent) ----------
router.put("/:userId/roles/:roleId", requirePermission("roles:assign"), loadUser, loadRole, async (req, res) => {
  const missing = missingPermissions(req.role.permissions, req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể gán role '${req.role.code}' vì bạn không có quyền: ${missing.join(", ")}.`);
  await User.updateOne({ _id: req.target._id }, { $addToSet: { roles: req.role._id } });
  res.status(204).end();
});

// ---------- UR3: DELETE /users/:userId/roles/:roleId ----------
router.delete("/:userId/roles/:roleId", requirePermission("roles:assign"), loadUser, loadRole, async (req, res) => {
  if (String(req.target._id) === String(req.user._id))
    return fail(res, 403, "SELF_ACTION_FORBIDDEN", "Bạn không thể tự gỡ vai trò của chính mình.");
  const missing = missingPermissions(req.role.permissions, req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể gỡ role '${req.role.code}' vì bạn không có quyền: ${missing.join(", ")}.`);
  if (req.role.code === "super-admin" && (await isLastSuperAdmin(req.target)))
    return fail(res, 409, "LAST_SUPER_ADMIN", "Không thể gỡ super-admin của super-admin active cuối cùng.");
  await User.updateOne({ _id: req.target._id }, { $pull: { roles: req.role._id } });
  res.status(204).end();
});

module.exports = router;
