// Sinh file Postman collection RBAC.postman_collection.json (T01–T24, mỗi request có test kiểm tra mã trạng thái).
// Chạy: node postman/build-collection.js
const fs = require("fs");
const path = require("path");

const stamp = "{{runId}}";
const items = [];

function req({ name, method = "GET", url, token, body, rawBody, headers = {}, tests = [], pre = [] , expectStatus, expectCode, expectIssue, save }) {
  const header = Object.entries(headers).map(([key, value]) => ({ key, value }));
  if (body !== undefined || rawBody !== undefined) header.push({ key: "Content-Type", value: "application/json" });
  const exec = [];
  if (expectStatus !== undefined)
    exec.push(`pm.test("Status là ${expectStatus}", () => pm.response.to.have.status(${expectStatus}));`);
  if (expectCode)
    exec.push(`pm.test("error.code là ${expectCode}", () => pm.expect(pm.response.json().error.code).to.eql("${expectCode}"));`);
  if (expectIssue)
    exec.push(`pm.test("details có issue ${expectIssue}", () => pm.expect(pm.response.json().error.details.map(d => d.issue)).to.include("${expectIssue}"));`);
  exec.push(...tests);
  if (save) exec.push(`if (pm.response.code < 300) { const j = pm.response.json(); ${save} }`);
  const r = {
    name,
    request: {
      method,
      header,
      url: { raw: `{{baseUrl}}${url}`, host: ["{{baseUrl}}"], path: url.split("?")[0].split("/").filter(Boolean), query: (url.split("?")[1] || "").split("&").filter(Boolean).map((p) => { const [key, ...v] = p.split("="); return { key, value: v.join("=") }; }) },
    },
    event: [{ listen: "test", script: { type: "text/javascript", exec } }],
  };
  if (pre.length) r.event.push({ listen: "prerequest", script: { type: "text/javascript", exec: pre } });
  if (token) r.request.auth = { type: "bearer", bearer: [{ key: "token", value: `{{${token}}}`, type: "string" }] };
  if (body !== undefined) r.request.body = { mode: "raw", raw: JSON.stringify(body, null, 2) };
  if (rawBody !== undefined) r.request.body = { mode: "raw", raw: rawBody };
  return r;
}

const login = (name, email, varName) =>
  req({
    name, method: "POST", url: "/auth/tokens",
    body: { grantType: "password", email, password: "Admin@2026" },
    expectStatus: 200,
    save: `pm.collectionVariables.set("${varName}", j.accessToken);`,
  });

const setup = [
  req({ name: "Khởi tạo runId", url: "/health".replace("/health", "/permissions"), token: undefined, pre: ['pm.collectionVariables.set("runId", String(Date.now()));'], tests: [] , expectStatus: 401, expectCode: "UNAUTHENTICATED" }),
  login("Đăng nhập super-admin", "duc.pt235296@sis.hust.edu.vn", "tokenSA"),
  login("Đăng nhập user-manager", "cuong.ph235286@sis.hust.edu.vn", "tokenUM"),
  login("Đăng nhập auditor", "duong.nt235311@sis.hust.edu.vn", "tokenAU"),
  login("Đăng nhập member", "thanh.mn235431@sis.hust.edu.vn", "tokenMB"),
  req({
    name: "Lấy id các vai trò", url: "/roles?limit=100", token: "tokenSA", expectStatus: 200,
    save: `const by = Object.fromEntries(j.data.map(r => [r.code, r.id])); pm.collectionVariables.set("roleSA", by["super-admin"]); pm.collectionVariables.set("roleUM", by["user-manager"]); pm.collectionVariables.set("roleAU", by["auditor"]); pm.collectionVariables.set("roleMB", by["member"]); pm.collectionVariables.set("roleTG", by["tro-giang"]);`,
  }),
  req({
    name: "Lấy id người dùng", url: "/users?limit=100", token: "tokenSA", expectStatus: 200,
    save: `const by = Object.fromEntries(j.data.map(u => [u.email, u.id])); pm.collectionVariables.set("idSA", by["duc.pt235296@sis.hust.edu.vn"]); pm.collectionVariables.set("idUM", by["cuong.ph235286@sis.hust.edu.vn"]); pm.collectionVariables.set("idMB", by["thanh.mn235431@sis.hust.edu.vn"]);`,
  }),
  req({
    name: "Tạo người dùng A (user-manager) cho T15", method: "POST", url: "/users", token: "tokenSA",
    body: { email: `a.${stamp}@sis.hust.edu.vn`, fullName: "Người dùng A", password: "Init@2026", roleIds: ["{{roleUM}}"] },
    expectStatus: 201, save: `pm.collectionVariables.set("idA", j.id);`,
  }),
  req({
    name: "Đăng nhập A", method: "POST", url: "/auth/tokens",
    body: { grantType: "password", email: `a.${stamp}@sis.hust.edu.vn`, password: "Init@2026" },
    expectStatus: 200, save: `pm.collectionVariables.set("tokenA", j.accessToken);`,
  }),
];

const T = [
  req({ name: "T01 GET /users không token", url: "/users", expectStatus: 401, expectCode: "UNAUTHENTICATED" }),
  req({ name: "T02 GET /users (member)", url: "/users", token: "tokenMB", expectStatus: 403, expectCode: "FORBIDDEN" }),
  req({ name: "T03 GET /users?page=2&limit=3&sort=fullName (auditor)", url: "/users?page=2&limit=3&sort=fullName", token: "tokenAU", expectStatus: 200,
    tests: ['pm.test("meta đúng", () => { const m = pm.response.json().meta; pm.expect(m.page).to.eql(2); pm.expect(m.limit).to.eql(3); pm.expect(m.totalItems).to.be.a("number"); pm.expect(m.totalPages).to.eql(Math.ceil(m.totalItems / 3)); });',
      'pm.test("sắp xếp theo fullName", () => { const n = pm.response.json().data.map(u => u.fullName); pm.expect(n).to.eql([...n].sort()); });'] }),
  req({ name: "T04 GET /users?q=nguyen&status=active (auditor)", url: "/users?q=nguyen&status=active", token: "tokenAU", expectStatus: 200,
    tests: ['pm.test("chỉ bản ghi khớp", () => pm.response.json().data.forEach(u => { pm.expect(u.status).to.eql("active"); pm.expect((u.fullName + u.email).toLowerCase()).to.include("nguyen"); }));'] }),
  req({ name: "T05 GET /users?limit=500 (auditor)", url: "/users?limit=500", token: "tokenAU", expectStatus: 400, expectCode: "INVALID_QUERY_PARAMETER" }),
  req({ name: "T06 POST /users hợp lệ (user-manager)", method: "POST", url: "/users", token: "tokenUM",
    body: { email: `le.cuong.${stamp}@sis.hust.edu.vn`, fullName: "Lê Văn Cường", phone: "+84901112233", password: "Init@2026", roleIds: ["{{roleMB}}"] },
    expectStatus: 201,
    tests: ['pm.test("có header Location", () => pm.expect(pm.response.headers.get("Location")).to.match(/\\/api\\/v1\\/users\\/[a-f0-9]{24}$/));',
      'pm.test("không lộ passwordHash", () => { const t = pm.response.text(); pm.expect(t).to.not.include("passwordHash"); pm.expect(t).to.not.include("_id"); });'],
    save: `pm.collectionVariables.set("idNew", j.id);` }),
  req({ name: "T07 POST /users trùng email (user-manager)", method: "POST", url: "/users", token: "tokenUM",
    body: { email: `le.cuong.${stamp}@sis.hust.edu.vn`, fullName: "Trùng Email", password: "Init@2026" }, expectStatus: 409, expectCode: "EMAIL_ALREADY_EXISTS" }),
  req({ name: "T08 POST /users mật khẩu 123 (user-manager)", method: "POST", url: "/users", token: "tokenUM",
    body: { email: `weak.${stamp}@sis.hust.edu.vn`, fullName: "Mật khẩu yếu", password: "123" }, expectStatus: 400, expectCode: "VALIDATION_ERROR", expectIssue: "WEAK_PASSWORD" }),
  req({ name: "T09 POST /users roleIds: [super-admin] (user-manager)", method: "POST", url: "/users", token: "tokenUM",
    body: { email: `esc.${stamp}@sis.hust.edu.vn`, fullName: "Leo thang", password: "Init@2026", roleIds: ["{{roleSA}}"] }, expectStatus: 403, expectCode: "PRIVILEGE_ESCALATION" }),
  req({ name: "T10 PATCH /users/:id chỉ phone (user-manager)", method: "PATCH", url: "/users/{{idNew}}", token: "tokenUM",
    body: { phone: "+84911222333" }, expectStatus: 200,
    tests: ['pm.test("trường khác giữ nguyên", () => { const u = pm.response.json(); pm.expect(u.phone).to.eql("+84911222333"); pm.expect(u.fullName).to.eql("Lê Văn Cường"); pm.expect(u.email).to.include("le.cuong."); });'] }),
  req({ name: "T11 PATCH /users/:id có roles (user-manager)", method: "PATCH", url: "/users/{{idNew}}", token: "tokenUM",
    body: { roles: ["{{roleSA}}"] }, expectStatus: 400, expectCode: "VALIDATION_ERROR", expectIssue: "FIELD_NOT_ALLOWED",
    tests: ['pm.test("code là FIELD_NOT_ALLOWED ở details", () => pm.expect(pm.response.json().error.details[0].issue).to.eql("FIELD_NOT_ALLOWED"));'] }),
  req({ name: "T12 PATCH chính mình status locked (user-manager)", method: "PATCH", url: "/users/{{idUM}}", token: "tokenUM",
    body: { status: "locked" }, expectStatus: 403, expectCode: "SELF_ACTION_FORBIDDEN" }),
  req({ name: "T13a PUT /users/:id/roles/<auditor> lần 1 (user-manager)", method: "PUT", url: "/users/{{idNew}}/roles/{{roleAU}}", token: "tokenUM", expectStatus: 204 }),
  req({ name: "T13b PUT /users/:id/roles/<auditor> lần 2 (user-manager)", method: "PUT", url: "/users/{{idNew}}/roles/{{roleAU}}", token: "tokenUM", expectStatus: 204 }),
  req({ name: "T13c Vai trò không bị trùng", url: "/users/{{idNew}}/roles", token: "tokenSA", expectStatus: 200,
    tests: ['pm.test("auditor chỉ xuất hiện 1 lần", () => pm.expect(pm.response.json().data.filter(r => r.code === "auditor").length).to.eql(1));'] }),
  req({ name: "T14 PUT /users/:id/roles/<super-admin> (user-manager)", method: "PUT", url: "/users/{{idNew}}/roles/{{roleSA}}", token: "tokenUM", expectStatus: 403, expectCode: "PRIVILEGE_ESCALATION" }),
  req({ name: "T15a Super-admin gỡ user-manager của A", method: "DELETE", url: "/users/{{idA}}/roles/{{roleUM}}", token: "tokenSA", expectStatus: 204 }),
  req({ name: "T15b A gọi GET /users bằng token cũ", url: "/users", token: "tokenA", expectStatus: 403, expectCode: "FORBIDDEN" }),
  req({ name: "T16 DELETE /users/:id (user-manager)", method: "DELETE", url: "/users/{{idNew}}", token: "tokenUM", expectStatus: 403, expectCode: "FORBIDDEN" }),
  req({ name: "T17a DELETE /users/:id (super-admin)", method: "DELETE", url: "/users/{{idNew}}", token: "tokenSA", expectStatus: 204 }),
  req({ name: "T17b GET /users/:id sau khi xóa", url: "/users/{{idNew}}", token: "tokenSA", expectStatus: 404, expectCode: "USER_NOT_FOUND" }),
  req({ name: "T17c Đăng nhập tài khoản đã xóa", method: "POST", url: "/auth/tokens",
    body: { grantType: "password", email: `le.cuong.${stamp}@sis.hust.edu.vn`, password: "Init@2026" }, expectStatus: 401, expectCode: "INVALID_CREDENTIALS" }),
  req({ name: "T18 GET /users/abc (super-admin)", url: "/users/abc", token: "tokenSA", expectStatus: 404, expectCode: "USER_NOT_FOUND" }),
  req({ name: "T19 POST /roles mã trùng (super-admin)", method: "POST", url: "/roles", token: "tokenSA",
    body: { code: "tro-giang", name: "Trùng mã", permissions: [] }, expectStatus: 409, expectCode: "ROLE_CODE_EXISTS" }),
  req({ name: "T20 PUT /roles/<member>/permissions (super-admin)", method: "PUT", url: "/roles/{{roleMB}}/permissions", token: "tokenSA",
    body: { permissions: ["users:read"] }, expectStatus: 409, expectCode: "SYSTEM_ROLE_PROTECTED" }),
  req({ name: "T21 DELETE /roles/<role đang dùng> (super-admin)", method: "DELETE", url: "/roles/{{roleTG}}", token: "tokenSA", expectStatus: 409, expectCode: "ROLE_IN_USE" }),
  req({ name: "T22 PUT /roles/:id/permissions có users:fly (super-admin)", method: "PUT", url: "/roles/{{roleTG}}/permissions", token: "tokenSA",
    body: { permissions: ["users:read", "users:fly"] }, expectStatus: 400, expectCode: "PERMISSION_NOT_FOUND" }),
  req({ name: "T23 Header tự đặt X-User-Role: admin với token member", url: "/users", token: "tokenMB", headers: { "X-User-Role": "admin" }, expectStatus: 403, expectCode: "FORBIDDEN" }),
  req({ name: "T24 POST /users body JSON hỏng (user-manager)", method: "POST", url: "/users", token: "tokenUM", rawBody: '{ "email": "x@y.z", ', expectStatus: 400, expectCode: "MALFORMED_JSON" }),
];

const collection = {
  info: {
    name: "RBAC - T01-T24",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    description: "Chạy toàn bộ collection (Collection Runner / newman) theo đúng thứ tự. Cần chạy `node seed.js` trước để có dữ liệu mẫu.",
  },
  variable: [{ key: "baseUrl", value: "http://localhost:3001/api/v1" }],
  item: [
    { name: "00 Setup", item: setup },
    { name: "Test cases bắt buộc T01–T24", item: T },
  ],
};
fs.writeFileSync(path.join(__dirname, "RBAC.postman_collection.json"), JSON.stringify(collection, null, 2));
console.log("OK:", setup.length, "setup +", T.length, "test requests");
