# Báo cáo Ex. Fullstack RBAC (nội dung để chép vào mẫu Ex3-RBAC-MaSV-HoTenSV.docx)

**Họ tên / MSSV:** Phạm Trung Đức / 20235296
**Repo GitHub:** https://github.com/trungduc1120/rbac
**Frontend online:** https://trungduc1120.github.io/rbac/
**Backend online:** https://rbac-api-6y47.onrender.com/api/v1 (MongoDB Atlas)
**Tài khoản thử:** duc.pt235296@sis.hust.edu.vn / Admin@2026 (super-admin)

## 1. Kiến trúc
- Backend Express 5 + Mongoose, 3 collection: `permissions` (seed, chỉ đọc), `roles` (mảng mã quyền), `users` (mảng ObjectId `roles`).
- Token JWT chỉ chứa `sub`. Mỗi request `authenticate` nạp lại user + role từ CSDL và tính quyền hiệu lực = hợp quyền của mọi role → gỡ role có hiệu lực ngay (T15).
- Endpoint gắn với permission qua `requirePermission(...)`, không có `if (role === ...)` nào.
- Chống leo thang đặc quyền (`missingPermissions`), super-admin cuối cùng (`isLastSuperAdmin`), xóa mềm, allow-list trường (chống mass assignment), thoát regex khi tìm kiếm.
- Frontend: React CDN, Axios instance + request interceptor (gắn Bearer) + response interceptor (chuẩn hóa lỗi, 401 → về đăng nhập), ẩn/hiện UI theo `me.permissions`.

## 2. Kết quả kiểm thử
`newman run postman/RBAC.postman_collection.json`: 38 request, 69 assertion, 0 lỗi (T01–T24 đều đạt).
Đã chạy cùng bộ Postman trực tiếp vào bản online: 38 request, 69 assertion, 0 lỗi.
Kiểm thử giao diện bằng Playwright: đăng nhập 4 vai trò, thêm/sửa/khóa người dùng, gán vai trò (allSettled), tạo vai trò, phân trang, debounce tìm kiếm, xóa token → về đăng nhập, responsive 390px.

## 3. Ảnh chụp (docs/screenshots; ảnh online-*.png chụp từ bản triển khai)
01 super-admin/Người dùng · 02 super-admin/Vai trò · 03 user-manager · 04 member (chỉ tab Hồ sơ) · 05 validation · 06 gán vai trò · 07 modal vai trò · 08 hết phiên · 09 mobile.

## 4. Câu hỏi vấn đáp nên chuẩn bị
- Vì sao sai email và sai mật khẩu cùng một thông điệp? (tránh dò tài khoản)
- Vì sao quyền tra từ CSDL ở mỗi request thay vì nhét vào token? (BR-07)
- 403 khác 409 thế nào? Vì sao PUT/`$addToSet` là idempotent? Vì sao xóa mềm? Vì sao `escapeRegex`, thêm `_id` vào sort?
- `Promise.all` khác `Promise.allSettled`; sessionStorage vs localStorage (XSS).
