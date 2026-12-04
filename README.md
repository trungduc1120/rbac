# Ex. Fullstack RBAC — Quản lý người dùng & phân quyền

Ứng dụng Fullstack có đăng nhập JWT và phân quyền theo vai trò (RBAC).
Backend: Node.js, Express 5, MongoDB/Mongoose, bcryptjs, jsonwebtoken. Frontend: React (CDN) + Axios, một file `frontend/index.html`.

```
backend/    API (server.js, seed.js, models/, middleware/, routes/, utils/)
frontend/   index.html
postman/    RBAC.postman_collection.json (T01–T24) + build-collection.js
docs/       ảnh chụp giao diện, BAOCAO.md (nội dung báo cáo)
```

## Chạy local

```bash
cd backend
cp .env.example .env        # điền MONGODB_URI, JWT_SECRET
npm install
npm run seed                # xóa & tạo lại permissions, roles, users mẫu
npm start                   # http://localhost:3001/api/v1
```

Không có MongoDB? Chạy bằng DB trong bộ nhớ (tự seed, mất dữ liệu khi tắt): `npm run dev:memory`.

Frontend: mở `frontend/` bằng VS Code Live Server (`http://127.0.0.1:5500`) hoặc `python -m http.server 5500 --bind 127.0.0.1`.
Không mở bằng `file://` (CORS). Đổi backend: sửa hằng `API_BASE` trong `index.html` hoặc thêm `?api=<url>` vào địa chỉ trang.

## Tài khoản mẫu (mật khẩu `Admin@2026`)

| Email | Họ tên | Vai trò |
|---|---|---|
| duc.pt235296@sis.hust.edu.vn | Phạm Trung Đức | super-admin |
| cuong.ph235286@sis.hust.edu.vn | Phạm Hùng Cường | user-manager |
| duong.nt235311@sis.hust.edu.vn | Nguyễn Tùng Dương | auditor |
| hoang.bl235332@sis.hust.edu.vn | Bùi Lê Hoàng | tro-giang (vai trò tự tạo) |
| thanh.mn235431@sis.hust.edu.vn | Mai Nhật Thành | member |
| tuyen.pn@, dan.tb@, hung.nm@sis.hust.edu.vn | Phạm Ngọc Tuyên, Trần Bá Dân, Nguyễn Mạnh Hùng | member |

> Email của 3 bạn xung quanh là suy ra theo quy ước, sửa trong `backend/seed.js` nếu khác rồi `npm run seed`.

## Kiểm thử

Backend đang chạy + đã seed, rồi:

```bash
npx newman run postman/RBAC.postman_collection.json
```

Hoặc import collection vào Postman và chạy Collection Runner. Sinh lại collection: `node postman/build-collection.js`.

## Triển khai online

1. **MongoDB Atlas**: tạo cluster miễn phí, user DB, cho phép IP `0.0.0.0/0`, lấy `MONGODB_URI` (db `it4409_rbac`), chạy `npm run seed` một lần với URI đó.
2. **Backend (Render/Railway)**: root `backend`, build `npm install`, start `npm start`; biến môi trường `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS=<origin frontend>`. (Có sẵn `render.yaml`.)
3. **Frontend (GitHub Pages/Netlify/Vercel)**: publish thư mục `frontend/`; sửa `API_BASE` trỏ tới `https://<backend>/api/v1`.
