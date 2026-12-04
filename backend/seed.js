require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem vai trò và quyền của vai trò"],
  ["roles:create", "Tạo vai trò"],
  ["roles:update", "Sửa vai trò, thay bộ quyền của vai trò"],
  ["roles:delete", "Xóa vai trò"],
  ["roles:assign", "Gán / gỡ vai trò cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({ code, resource: code.split(":")[0], action: code.split(":")[1], description }));

const ALL = PERMISSIONS.map((p) => p.code);

// Ma trận quyền mục II.1.5
const ROLES = [
  { code: "super-admin", name: "Quản trị viên tối cao", description: "Toàn quyền hệ thống", isSystem: true, permissions: ALL },
  {
    code: "user-manager", name: "Quản lý người dùng", description: "Quản lý người dùng và gán vai trò", isSystem: true,
    permissions: ["users:read", "users:create", "users:update", "roles:read", "roles:assign", "permissions:read"],
  },
  { code: "auditor", name: "Kiểm toán viên", description: "Chỉ xem", isSystem: true, permissions: ["users:read", "roles:read", "permissions:read"] },
  { code: "member", name: "Thành viên", description: "Thành viên thông thường, không có quyền quản trị", isSystem: true, permissions: [] },
  // Vai trò tự tạo (không phải hệ thống) — yêu cầu mục 1.11
  { code: "tro-giang", name: "Trợ giảng", description: "Hỗ trợ xem danh sách người dùng", isSystem: false, permissions: ["users:read", "roles:read"] },
];

// Dữ liệu theo mục 1.11: bản thân (super-admin), nhóm BTL (user-manager, auditor...), bạn xung quanh (member).
// Email của 3 bạn xung quanh là email suy ra theo quy ước HUST (chưa xác nhận) — sửa nếu cần rồi chạy lại `npm run seed`.
const DEFAULT_PASSWORD = "Admin@2026";
const USERS = [
  { email: "duc.pt235296@sis.hust.edu.vn", fullName: "Phạm Trung Đức", roles: ["super-admin"] },
  { email: "cuong.ph235286@sis.hust.edu.vn", fullName: "Phạm Hùng Cường", roles: ["user-manager"] },
  { email: "duong.nt235311@sis.hust.edu.vn", fullName: "Nguyễn Tùng Dương", roles: ["auditor"] },
  { email: "hoang.bl235332@sis.hust.edu.vn", fullName: "Bùi Lê Hoàng", roles: ["tro-giang"] },
  { email: "thanh.mn235431@sis.hust.edu.vn", fullName: "Mai Nhật Thành", roles: ["member"] },
  { email: "tuyen.pn@sis.hust.edu.vn", fullName: "Phạm Ngọc Tuyên", roles: ["member"] },
  { email: "dan.tb@sis.hust.edu.vn", fullName: "Trần Bá Dân", roles: ["member"] },
  { email: "hung.nm@sis.hust.edu.vn", fullName: "Nguyễn Mạnh Hùng", roles: ["member"] },
].map((u) => ({ password: DEFAULT_PASSWORD, ...u }));

// Xóa dữ liệu cũ của 3 collection rồi tạo lại. Yêu cầu đã kết nối mongoose.
async function seed() {
  await Promise.all([Permission.deleteMany({}), Role.deleteMany({}), User.deleteMany({})]);
  await Promise.all([Permission.init(), Role.init(), User.init()]);

  await Permission.insertMany(PERMISSIONS);
  const roles = await Role.insertMany(ROLES);
  const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

  for (const u of USERS) {
    await User.create({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone ?? null,
      passwordHash: await bcrypt.hash(u.password, 10),
      roles: u.roles.map((code) => roleId[code]),
    });
  }
  console.log(`Đã tạo ${PERMISSIONS.length} quyền, ${roles.length} vai trò, ${USERS.length} người dùng.`);
}

module.exports = { seed };

if (require.main === module) {
  (async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await seed();
    await mongoose.disconnect();
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
