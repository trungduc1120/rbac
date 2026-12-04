const express = require("express");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");
const { authenticate, requirePermission } = require("../middleware/auth");
const { loadRole } = require("../middleware/loaders");
const { missingPermissions } = require("../utils/rbac");
const {
  fail, detail, notAllowedFields, parsePaging, parseSort, escapeRegex, pageMeta, roleView,
} = require("../utils/http");

const router = express.Router();
router.use(authenticate);

// Số người dùng (chưa bị xóa) đang mang role
const countUsers = (roleId) => User.countDocuments({ roles: roleId, status: { $ne: "deleted" } });

const validationFail = (res, details) => fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
const bodyOf = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});
const schemaDetails = (err) =>
  err ? Object.values(err.errors).map((e) => detail(e.path, e.kind === "required" ? "REQUIRED" : "INVALID_VALUE", e.message)) : [];

// Kiểm tra mảng mã quyền: đúng kiểu và tồn tại trong danh mục. Trả về null nếu hợp lệ
async function checkPermissionList(perms) {
  if (!Array.isArray(perms) || !perms.every((p) => typeof p === "string"))
    return { status: 400, code: "VALIDATION_ERROR", message: "Dữ liệu đầu vào không hợp lệ.", details: [detail("permissions", "INVALID_TYPE", "permissions phải là mảng mã quyền.")] };
  const known = new Set((await Permission.find({ code: { $in: perms } })).map((p) => p.code));
  const unknown = perms.filter((p) => !known.has(p));
  if (unknown.length)
    return {
      status: 400, code: "PERMISSION_NOT_FOUND", message: "Danh sách quyền chứa mã không tồn tại.",
      details: unknown.map((p) => detail("permissions", "NOT_FOUND", `Quyền '${p}' không tồn tại.`)),
    };
  return null;
}

// ---------- R1: GET /roles ----------
router.get("/", requirePermission("roles:read"), async (req, res) => {
  const q = req.query;
  const details = [];
  const { page, limit } = parsePaging(q, details);
  const sort = parseSort(typeof q.sort === "string" ? q.sort : q.sort === undefined ? "name" : "?", ["name", "code", "createdAt"], details);
  if (q.q !== undefined && typeof q.q !== "string") details.push(detail("q", "INVALID_VALUE", "q phải là chuỗi."));
  if (details.length) return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);

  const filter = {};
  if (q.q && q.q.trim()) {
    const re = { $regex: escapeRegex(q.q.trim()), $options: "i" };
    filter.$or = [{ name: re }, { code: re }];
  }
  const [items, totalItems] = await Promise.all([
    Role.find(filter).sort({ ...(Object.keys(sort).length ? sort : { name: 1 }), _id: 1 }).skip((page - 1) * limit).limit(limit),
    Role.countDocuments(filter),
  ]);
  const counts = await Promise.all(items.map((r) => countUsers(r._id)));
  res.json({ data: items.map((r, i) => roleView(r, counts[i])), meta: pageMeta(page, limit, totalItems) });
});

// ---------- R2: POST /roles ----------
router.post("/", requirePermission("roles:create"), async (req, res) => {
  const body = bodyOf(req);
  const details = notAllowedFields(body, ["code", "name", "description", "permissions"]);
  if ("description" in body && body.description !== null && typeof body.description !== "string")
    details.push(detail("description", "INVALID_TYPE", "description phải là chuỗi hoặc null."));
  const permissions = body.permissions === undefined ? [] : body.permissions;
  const draft = new Role({ code: body.code, name: body.name, description: body.description ?? null });
  details.push(...schemaDetails(draft.validateSync()));
  if (details.length) return validationFail(res, details);

  const bad = await checkPermissionList(permissions);
  if (bad) return fail(res, bad.status, bad.code, bad.message, bad.details);
  const missing = missingPermissions(permissions, req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể cấp quyền bạn không có: ${missing.join(", ")}.`);
  if (await Role.exists({ code: draft.code })) return fail(res, 409, "ROLE_CODE_EXISTS", "Mã vai trò đã tồn tại.");

  const role = await Role.create({ code: draft.code, name: draft.name, description: draft.description, permissions: [...new Set(permissions)] });
  res.status(201).location(`${req.baseUrl}/${role._id}`).json(roleView(role, 0));
});

// ---------- R3: GET /roles/:roleId ----------
router.get("/:roleId", requirePermission("roles:read"), loadRole, async (req, res) => {
  res.json(roleView(req.role, await countUsers(req.role._id)));
});

// ---------- R4: PATCH /roles/:roleId ----------
router.patch("/:roleId", requirePermission("roles:update"), loadRole, async (req, res) => {
  const body = bodyOf(req);
  const details = notAllowedFields(body, ["name", "description"]);
  if (Object.keys(body).length === 0) details.push(detail("body", "EMPTY", "Cần gửi ít nhất một trường để cập nhật."));
  if ("description" in body && body.description !== null && typeof body.description !== "string")
    details.push(detail("description", "INVALID_TYPE", "description phải là chuỗi hoặc null."));
  if (details.length) return validationFail(res, details);

  const role = req.role;
  if ("name" in body) role.name = body.name;
  if ("description" in body) role.description = body.description;
  const err = role.validateSync();
  if (err) return validationFail(res, schemaDetails(err));
  await role.save();
  res.json(roleView(role, await countUsers(role._id)));
});

// ---------- R5: DELETE /roles/:roleId ----------
router.delete("/:roleId", requirePermission("roles:delete"), loadRole, async (req, res) => {
  if (req.role.isSystem) return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể xóa vai trò hệ thống.");
  if ((await countUsers(req.role._id)) > 0) return fail(res, 409, "ROLE_IN_USE", "Vai trò đang được gán cho người dùng.");
  await req.role.deleteOne();
  res.status(204).end();
});

// ---------- RP1: GET /roles/:roleId/permissions ----------
router.get("/:roleId/permissions", requirePermission("roles:read"), loadRole, async (req, res) => {
  const items = await Permission.find({ code: { $in: req.role.permissions } }).sort({ resource: 1, code: 1 });
  res.json({
    data: items.map((p) => ({ code: p.code, resource: p.resource, action: p.action, description: p.description })),
    meta: { totalItems: items.length },
  });
});

// ---------- RP2: PUT /roles/:roleId/permissions ----------
router.put("/:roleId/permissions", requirePermission("roles:update"), loadRole, async (req, res) => {
  const role = req.role;
  if (role.isSystem) return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể đổi bộ quyền của vai trò hệ thống.");

  const body = bodyOf(req);
  const details = notAllowedFields(body, ["permissions"]);
  if (details.length) return validationFail(res, details);
  const bad = await checkPermissionList(body.permissions);
  if (bad) return fail(res, bad.status, bad.code, bad.message, bad.details);

  const next = [...new Set(body.permissions)];
  const old = role.permissions;
  // Chống leo thang trên phần thay đổi: quyền được thêm vào và quyền bị bớt đi
  const changed = [...next.filter((p) => !old.includes(p)), ...old.filter((p) => !next.includes(p))];
  const missing = missingPermissions(changed, req.permissions);
  if (missing.length)
    return fail(res, 403, "PRIVILEGE_ESCALATION", `Không thể thêm/bớt quyền bạn không có: ${missing.join(", ")}.`);

  role.permissions = next;
  await role.save();
  res.json(roleView(role, await countUsers(role._id)));
});

module.exports = router;
