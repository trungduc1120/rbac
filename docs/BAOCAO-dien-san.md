# Số liệu thật để điền vào mẫu báo cáo (chỉ phần khách quan)

> Các mục 3.1 (nhật ký), 4.1 (sơ đồ tự vẽ), 5.4, **mục 8 (10 câu phân tích)**, 10 và các ảnh S-xx chụp DevTools/Render/Atlas
> cần do chính bạn làm. Mẫu báo cáo yêu cầu điều đó. File này chỉ cung cấp dữ kiện kiểm chứng được từ repo.

## 1.1 Đường dẫn
| Hạng mục | Giá trị |
|---|---|
| Repo | https://github.com/trungduc1120/rbac (public) |
| Commit được chấm | lấy hash đầy đủ của commit cuối trước hạn nộp bằng `git rev-parse HEAD` (hiện tại `dc208f9be67cf0477ba040256185712982d8bbd5`) |
| Frontend | https://trungduc1120.github.io/rbac/ |
| Backend Base URL | https://rbac-api-6y47.onrender.com/api/v1 |
| Postman | `postman/RBAC.postman_collection.json` (T01–T24) |

## 1.3 Môi trường
| Thành phần | Giá trị |
|---|---|
| Node.js | v22.20.0 |
| Express / Mongoose | express 5.x / mongoose 9.x (xem `backend/package.json`) |
| CSDL | MongoDB Atlas M0 (Free), AWS Hong Kong (ap-east-1), database `it4409_rbac` |
| Backend | Render – Web Service, gói Free, root `backend`, build `npm install`, start `npm start` |
| Frontend | GitHub Pages (workflow `.github/workflows/pages.yml`, thư mục `frontend/`) |

## 2.1 Bảng hoàn thành (theo kết quả đã kiểm thử)
Mục 1–16: **Hoàn thành**. Mục 17 (mở rộng): **Chưa làm** (không có refresh token, 429, PATCH /me, nhật ký, ETag). Tự kiểm lại trước khi ghi.

## 3.2 Lịch sử commit
Chạy lại lệnh trong mẫu để dán kết quả thật. Lưu ý: hiện repo chỉ có 6 commit (mẫu yêu cầu tối thiểu 10 commit có nội dung).

## 4.2 Khác biệt so với đề bài
| # | Đề | Đã làm | Lý do |
|---|---|---|---|
| 1 | Seed 4 vai trò hệ thống | Thêm vai trò tùy chỉnh `tro-giang` | yêu cầu mục 1.11 |
| 2 | `GET /health` không có trong đề | Thêm `/health` | health check cho Render |
| 3 | (đối chiếu thêm) | — | tự bổ sung nếu bạn thấy khác |

## 4.3 Bản đồ endpoint → mã nguồn (commit dc208f9)
| Endpoint | Vị trí | Permission |
|---|---|---|
| POST /auth/tokens | backend/routes/auth.js:11 | công khai |
| GET /me | backend/routes/auth.js:32 | đã đăng nhập |
| GET /users | backend/routes/users.js:25 | users:read |
| POST /users | backend/routes/users.js:52 | users:create (+ roles:assign nếu có roleIds) |
| PATCH /users/:userId | backend/routes/users.js:101 | users:update |
| DELETE /users/:userId | backend/routes/users.js:128 | users:delete |
| PUT /users/:userId/roles/:roleId | backend/routes/users.js:145 | roles:assign |
| DELETE /users/:userId/roles/:roleId | backend/routes/users.js:154 | roles:assign |
| POST /roles | backend/routes/roles.js:60 | roles:create |
| PUT /roles/:roleId/permissions | backend/routes/roles.js:122 | roles:update |
| DELETE /roles/:roleId | backend/routes/roles.js:105 | roles:delete |

Middleware: `authenticate` backend/middleware/auth.js:6, `requirePermission` auth.js:31. Mã 401 ở auth.js:8, 15, 16, 22 và routes/auth.js:21; mã 403 ở auth.js:35 và routes/auth.js:22.

## 5.2 Biến môi trường
| Tên | Mục đích |
|---|---|
| MONGODB_URI | chuỗi kết nối Atlas (local: Atlas hoặc DB trong bộ nhớ; host: Atlas) |
| JWT_SECRET | khóa ký JWT |
| ACCESS_TOKEN_TTL | thời hạn token (giây), 3600 |
| CORS_ORIGINS | origin frontend được phép: `https://trungduc1120.github.io` |

## 5.3 Các bước triển khai đã thực hiện
1. Atlas: dùng cluster M0 sẵn có, tạo database user, Network Access thêm `0.0.0.0/0`, chuỗi kết nối có tên DB `it4409_rbac`.
2. `node seed.js` với `MONGODB_URI` của Atlas để tạo permissions/roles/users.
3. Render: New → Web Service, repo `trungduc1120/rbac`, Root Directory `backend`, Build `npm install`, Start `npm start`, gói Free, 4 biến môi trường ở trên. (Chọn Web Service thay vì Blueprint vì Blueprint yêu cầu thẻ thanh toán.)
4. GitHub Pages: Settings → Pages → Source = GitHub Actions; `frontend/config.js` trỏ tới backend; workflow deploy thư mục `frontend/`.

## 7.1 Kết quả Postman trên bản online
Đã chạy `newman run postman/RBAC.postman_collection.json --env-var baseUrl=https://rbac-api-6y47.onrender.com/api/v1`: **38 request, 69 assertion, 0 lỗi**. T01–T24 đều đạt, kết quả thực tế trùng cột "Kỳ vọng" của mẫu. Hãy tự chạy lại bằng Postman Collection Runner để chụp ảnh S15.

## 7.2 Test chưa đạt
Đạt toàn bộ (T01–T24).
