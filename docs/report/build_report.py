# Dựng báo cáo Word từ mẫu: python build_report.py <template.docx> <shots_dir> <out.docx>
import sys, copy, re
import docx
from docx.shared import Inches, Pt
from docx.table import Table
from docx.text.paragraph import Paragraph
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

tpl, shots, out = sys.argv[1:4]
d = docx.Document(tpl)
body = list(d.element.body.iterchildren())
tables = d.tables
DRAFT = "[BẢN NHÁP – đọc hiểu, chạy lại và viết lại bằng lời của bạn] "

def strip_fmt(el):
    for h in el.iter(qn("w:highlight")): h.getparent().remove(h)
    for s in list(el.iter(qn("w:shd"))): s.getparent().remove(s)

def set_par(p, text):
    runs = p.runs
    if not runs:
        p.add_run(text); return p
    runs[0].text = text
    for r in runs[1:]: r._r.getparent().remove(r._r)
    strip_fmt(p._p)
    return p

def set_cell(cell, text):
    ps = cell.paragraphs
    set_par(ps[0], text)
    for p in ps[1:]: p._p.getparent().remove(p._p)
    strip_fmt(cell._tc)

def add_par_after(p, text):
    new = copy.deepcopy(p._p); p._p.addnext(new)
    np_ = Paragraph(new, p._parent); set_par(np_, text); return np_

def fill_box(tbl, lines, draft=True):
    """Hộp 1x1 có nhãn 'Trả lời:' -> điền câu trả lời bên dưới nhãn."""
    cell = tbl.cell(0, 0)
    ps = cell.paragraphs
    idx = next(i for i, p in enumerate(ps) if p.text.strip().startswith("Trả lời"))
    first = ps[idx]
    rest = ps[idx + 1:]
    for p in rest[1:]: p._p.getparent().remove(p._p)
    target = rest[0] if rest else add_par_after(first, "")
    texts = ([DRAFT.strip()] if draft else []) + lines
    set_par(target, texts[0])
    last = target
    for t in texts[1:]:
        last = add_par_after(last, t)
    strip_fmt(cell._tc)

def put_image(tbl, img, caption_extra=None, width=6.0, note=None):
    cell = tbl.cell(0, 0)
    ps = cell.paragraphs
    set_par(ps[0], "")
    for p in ps[1:]: p._p.getparent().remove(p._p)
    ps[0].add_run().add_picture(img, width=Inches(width))
    if note:
        q = cell.add_paragraph(note)
        for r in q.runs: r.italic = True; r.font.size = Pt(9)
    strip_fmt(cell._tc)

def table_after_caption(tbl, text):
    """Thêm 1–2 câu mô tả vào dòng chú thích 'Hình Sxx' ngay sau bảng ảnh."""
    nxt = tbl._tbl.getnext()
    if nxt is not None and nxt.tag == qn("w:p"):
        p = Paragraph(nxt, tbl._parent)
        if p.text.startswith("Hình"):
            p.add_run(" — " + text)

def fill_rows(tbl, rows, start=1, strip=True):
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            if val is not None:
                set_cell(tbl.cell(start + i, j), val)

# ---------- Bìa ----------
t0 = tables[0]
set_cell(t0.cell(1, 1), "Phạm Trung Đức")
set_cell(t0.cell(2, 1), "20235296")
set_cell(t0.cell(4, 1), "duc.pt235296@sis.hust.edu.vn")
set_cell(t0.cell(5, 1), "Phạm Hùng Cường (20235286), Nguyễn Tùng Dương (20235311), Bùi Lê Hoàng (20235332), Phạm Trung Đức (20235296), Mai Nhật Thành (20235431)")

# ---------- Xóa phần hướng dẫn template ----------
start = next(e for e in body if e.tag == qn("w:p") and "HƯỚNG DẪN SỬ DỤNG TEMPLATE" in "".join(e.itertext()) and e.find(".//" + qn("w:pStyle")) is not None)
end = next(e for e in body if e.tag == qn("w:p") and "1. Thông tin nộp bài" in "".join(e.itertext()) and e.find(".//" + qn("w:pStyle")) is not None)
cur = start
while cur is not end:
    nxt = cur.getnext(); cur.getparent().remove(cur); cur = nxt
# giữ lại tham chiếu tables theo thứ tự cũ (T1 đã bị xóa khỏi tài liệu nhưng đối tượng vẫn dùng được)

# ---------- 1. Thông tin nộp bài ----------
T = {i: t for i, t in enumerate(tables)}
fill_rows(T[2], [
    (None, "https://github.com/trungduc1120/rbac", None),
    (None, "[điền hash đầy đủ của commit cuối cùng bằng: git rev-parse HEAD]", None),
    (None, "https://trungduc1120.github.io/rbac/", None),
    (None, "https://rbac-api-6y47.onrender.com/api/v1", None),
    (None, "postman/RBAC.postman_collection.json (trong repo)", None),
    (None, "Không có", None),
])
GV = "GiangVien@2026"
fill_rows(T[3], [
    (None, "gv.admin@rbac-demo.vn", GV),
    (None, "gv.manager@rbac-demo.vn", GV),
    (None, "gv.auditor@rbac-demo.vn", GV),
    (None, "gv.member@rbac-demo.vn", GV),
])
fill_rows(T[4], [
    (None, "v22.20.0"),
    (None, "express 5.x, mongoose 9.x (backend/package.json)"),
    (None, "MongoDB Atlas, cluster M0 (Free), AWS Hong Kong (ap-east-1), database it4409_rbac"),
    (None, "Render – Web Service, gói Free (root: backend)"),
    (None, "GitHub Pages (workflow .github/workflows/pages.yml, thư mục frontend/)"),
])

# ---------- 2. Tổng quan ----------
S = "Hoàn thành"
notes = [
 "POST /auth/tokens (400/401/403), GET /me kèm permissions; routes/auth.js",
 "authenticate nạp lại user+role từ CSDL mỗi request; requirePermission ở mọi router",
 "q ≥ 2 ký tự, status, roleId, sort allow-list, page/limit, Promise.all, escapeRegex",
 "Allow-list trường, WEAK_PASSWORD, mặc định member, ROLE_NOT_FOUND, PRIVILEGE_ESCALATION, Location",
 "Chỉ fullName/phone/email/status; SELF_ACTION_FORBIDDEN, LAST_SUPER_ADMIN, EMAIL_ALREADY_EXISTS",
 "Xóa mềm (status=deleted), chặn tự xóa và super-admin cuối cùng",
 "PUT dùng $addToSet (idempotent), DELETE dùng $pull, chống leo thang",
 "CRUD vai trò, PUT permissions, SYSTEM_ROLE_PROTECTED, ROLE_IN_USE",
 "GET /permissions (lọc resource), GET /roles/:roleId/permissions",
 "Mọi lỗi dạng {error:{code,message,details}}; 404 JSON; MALFORMED_JSON",
 "Axios instance, request interceptor gắn Bearer, response interceptor chuẩn hóa lỗi và xử lý 401",
 "Tab/nút ẩn hiện theo me.permissions",
 "Bảng + phân trang + debounce 400ms + modal Thêm/Sửa + modal Gán vai trò (Promise.allSettled)",
 "Bảng vai trò, modal vai trò với checkbox quyền theo resource",
 "Breakpoint 768px, bảng cuộn ngang, modal 95%",
 "MongoDB Atlas + Render + GitHub Pages",
 "Chưa làm",
]
extra = {16: "Không làm phần mở rộng (refresh token, 429, PATCH /me, nhật ký, ETag)"}
for i, n in enumerate(notes):
    set_cell(T[5].cell(1 + i, 2), "Chưa làm" if i == 16 else S)
    set_cell(T[5].cell(1 + i, 3), extra.get(i, n))
set_cell(T[5].cell(17, 1), "Phần mở rộng: không có")

fill_box(T[6], [
 "Em đã xây dựng ứng dụng quản lý người dùng và phân quyền RBAC: backend Express/MongoDB với đầy đủ 24 endpoint theo đặc tả, và frontend React (CDN) một file với đăng nhập, quản lý người dùng, vai trò, hồ sơ cá nhân và ẩn/hiện chức năng theo quyền.",
 "Quyền được tra lại từ CSDL ở mọi request nên việc gỡ vai trò có hiệu lực ngay; endpoint gắn với permission chứ không gắn với tên vai trò.",
 "Bộ Postman T01–T24 chạy trên bản online cho 38 request, 69 assertion, 0 lỗi. Phần em tự tin nhất là các quy tắc nghiệp vụ BR-01…BR-09 ở backend.",
 "Phần còn yếu: chưa làm các chức năng mở rộng; frontend dùng Babel chạy trong trình duyệt nên tải chậm; chưa có giới hạn số lần đăng nhập sai.",
 "Giới hạn cần biết: backend chạy gói Free của Render nên lần truy cập đầu sau thời gian dài không dùng có thể chậm 30–60 giây.",
])

# ---------- 3. Quá trình ----------
fill_rows(T[7], [
 ("04/12/2026", "Khởi tạo project, models, seed, middleware, routes, frontend, Postman T01–T24", "[điền]", "32653c3", "Test T03 so sánh thứ tự có dấu tiếng Việt khác với thứ tự sắp xếp của MongoDB"),
 ("04/12/2026", "Cấu hình triển khai: frontend/config.js, workflow GitHub Pages", "[điền]", "45913fe", "Chưa quyết định cách đưa backend lên host"),
 ("04/12/2026", "Triển khai backend lên Render, trỏ frontend tới backend online", "[điền]", "4d14199", "Render Blueprint đòi thẻ thanh toán → chuyển sang Web Service gói Free"),
 ("04/12/2026", "Cập nhật email các bạn xung quanh, nạp lại dữ liệu Atlas", "[điền]", "f861750", "Atlas báo chỉ cho 1 cluster Free mỗi project → dùng lại cluster có sẵn"),
 ("04/12/2026", "Chụp ảnh giao diện bản online, chạy lại Postman trên bản online", "[điền]", "dc208f9", "Workflow Pages lỗi vì chưa bật Pages (mục 5.4)"),
 ("04/12/2026", "Tài liệu số liệu cho báo cáo, tài khoản giảng viên", "[điền]", "fc16eb8", "—"),
])
set_cell(T[7].cell(7, 1), "[điền tổng số giờ]")
for p in d.paragraphs:
    if p.text.strip() == "[dán kết quả tại đây]":
        set_par(p, "[chạy lệnh git log ở trên và dán kết quả thật vào đây; hiện repo mới có ít commit]")
    if p.text.strip() == "[dán cây thư mục tại đây]":
        set_par(p, "rbac/\n├─ backend/ (server.js, seed.js, dev-memory.js, models/, middleware/, routes/, utils/, package.json, .env.example)\n├─ frontend/ (index.html, config.js)\n├─ postman/ (RBAC.postman_collection.json, build-collection.js)\n├─ docs/ (screenshots/, BAOCAO.md, BAOCAO-dien-san.md, report/)\n├─ .github/workflows/pages.yml\n├─ render.yaml\n└─ README.md")

# ---------- 4 ----------
fill_rows(T[9], [("1", "Không có trường /health", "Thêm GET /health (ngoài /api/v1)", "Health check cho Render"),
                 ("2", "—", "Không có khác biệt nào khác về tên trường, URI, mã lỗi", "—")])
fill_rows(T[10], [
 (None, "backend/routes/auth.js:11", None),
 (None, "backend/routes/auth.js:32", None),
 (None, "backend/routes/users.js:25", "users:read"),
 (None, "backend/routes/users.js:52", "users:create (+ roles:assign nếu có roleIds)"),
 (None, "backend/routes/users.js:101", "users:update"),
 (None, "backend/routes/users.js:128", "users:delete"),
 (None, "backend/routes/users.js:145", "roles:assign"),
 (None, "backend/routes/users.js:154", "roles:assign"),
 (None, "backend/routes/roles.js:60", "roles:create"),
 (None, "backend/routes/roles.js:122", "roles:update"),
 (None, "backend/routes/roles.js:105", "roles:delete"),
])

# ---------- 5 ----------
fill_box(T[11], [
 "Backend: Render Web Service gói Free vì deploy trực tiếp từ GitHub, không cần thẻ khi chọn Web Service (Blueprint thì bắt thẻ). CSDL: MongoDB Atlas M0 Free vì tương thích Mongoose. Frontend: GitHub Pages vì chỉ là một file HTML tĩnh và có workflow tự deploy.",
 "Giới hạn gói Free: web service của Render tự ngủ sau khoảng 15 phút không có truy cập, lần gọi đầu sau đó chậm 30–60 giây; Atlas M0 giới hạn 512 MB và 500 kết nối.",
])
fill_rows(T[12], [
 (None, "Chuỗi kết nối MongoDB Atlas", "Local dùng DB trong bộ nhớ (npm run dev:memory) hoặc Atlas; host dùng Atlas với user riêng"),
 (None, "Khóa ký và kiểm tra JWT", "Local giá trị tạm; host là chuỗi ngẫu nhiên dài"),
 (None, "Danh sách origin Frontend được phép gọi API", "Local http://127.0.0.1:5500; host https://trungduc1120.github.io"),
 ("ACCESS_TOKEN_TTL", "Thời hạn access token (giây)", "3600 ở cả hai nơi"),
])
fill_box(T[13], [
 "1. MongoDB Atlas: dùng cluster M0 sẵn có; tạo database user; Network Access thêm 0.0.0.0/0; lấy chuỗi kết nối kèm tên DB it4409_rbac.",
 "2. Nạp dữ liệu: đặt MONGODB_URI rồi chạy node seed.js trong thư mục backend.",
 "3. Render: New → Web Service → repo trungduc1120/rbac; Root Directory = backend; Build Command = npm install; Start Command = npm start; Instance Type = Free; thêm 4 biến môi trường (MONGODB_URI, JWT_SECRET, ACCESS_TOKEN_TTL, CORS_ORIGINS). Kiểm tra /health.",
 "4. Frontend: sửa frontend/config.js trỏ tới https://rbac-api-6y47.onrender.com/api/v1; bật GitHub Pages (Settings → Pages → Source = GitHub Actions); workflow tự publish thư mục frontend/.",
], draft=False)
fill_rows(T[16], [
 (None, "Workflow 'Deploy frontend to GitHub Pages' thất bại: HttpError: Not Found – Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions"),
 (None, "Xem annotation của lần chạy lỗi trên tab Actions (bước actions/configure-pages)"),
 (None, "Repository chưa bật Pages với nguồn GitHub Actions"),
 (None, "Settings → Pages → Source = GitHub Actions, rồi Re-run workflow (thay đổi cấu hình, không phải commit)"),
])
fill_rows(T[17], [
 (None, "[đo lại bằng DevTools sau ≥ 15 phút không truy cập]", "[điền]"),
 (None, "≈ 690 ms (3 lần đo: 686, 747, 654 ms)", "04/12/2026 ~16:42 (GMT+7)"),
 (None, "≈ 264 ms, 3.3 KB", "04/12/2026 ~16:42 (GMT+7)"),
 (None, "≈ 281 ms, 3.9 KB", "04/12/2026 ~16:42 (GMT+7)"),
 (None, "[đo lại bằng DevTools → Network, lọc Method = OPTIONS]", "[điền]"),
])
fill_box(T[18], [
 "Đo bằng script từ máy cá nhân nên chưa phải số liệu DevTools. Hiện chỉ có 12 người dùng nên limit=100 trả gần như cùng dữ liệu với limit=10 (3.9 KB so với 3.3 KB) và thời gian gần bằng nhau; chênh lệch sẽ lớn hơn khi có nhiều bản ghi.",
 "Preflight dự kiến xuất hiện ở mọi request từ origin của frontend sang backend vì có header Authorization (không thuộc nhóm header đơn giản); cần tự đếm lại bằng DevTools.",
], draft=False)

# ---------- 6. Ảnh minh họa ----------
NOTE = "Ảnh nháp chụp tự động trên bản online (chưa có thanh địa chỉ) — hãy chụp lại bằng trình duyệt để thấy URL."
imgs = {
 19: ("S03.png", "Đăng nhập sai mật khẩu: giao diện hiện thông báo của server 'Email hoặc mật khẩu không đúng.' (401)."),
 20: ("S04.png", "Đăng nhập thành công bằng tài khoản super-admin: header hiện họ tên, email, vai trò."),
 21: ("S05.png", "user-manager: không có nút Xóa, có nút Vai trò; dòng của chính mình có nút Khóa bị vô hiệu."),
 22: ("S06.png", "member: chỉ thấy tab Hồ sơ của tôi, danh sách quyền hiệu lực trống."),
 23: ("S07.png", "Danh sách người dùng khi tìm 'nguyen', thấy phân trang và tổng số."),
 24: ("S08.png", "Modal Thêm người dùng: lỗi trùng email do server trả về hiển thị dưới ô Email."),
 25: ("S09.png", "Modal Gán vai trò của user-manager: các vai trò vượt quyền bị vô hiệu kèm ghi chú."),
 26: ("S10.png", "Trang Vai trò: modal sửa vai trò tro-giang với checkbox quyền nhóm theo resource."),
 27: ("S11.png", "Xóa vai trò đang được gán: thông báo lỗi 409 ROLE_IN_USE từ server."),
 30: ("S14.png", "Giao diện ở độ rộng 390px."),
}
for ti, (f, cap) in imgs.items():
    w = 2.6 if f == "S14.png" else 6.0
    put_image(T[ti], f"{shots}/{f}", width=w, note=NOTE)
    table_after_caption(T[ti], cap)

GEN = "Ảnh dựng từ kết quả chạy thật (không phải ảnh chụp giao diện công cụ gốc)."
for ti, f, w, note, cap in [
 (8, "S00.png", 6.2, "Sơ đồ vẽ bằng HTML từ cấu hình thật; bạn nên tự vẽ lại bằng draw.io/Excalidraw.", "Trình duyệt tải frontend từ GitHub Pages, gọi API trên Render, Render kết nối MongoDB Atlas."),
 (31, "S15.png", 6.2, "Kết quả chạy newman (dòng lệnh) với baseUrl online. " + GEN + " Nên chụp lại bằng Postman Collection Runner.", "38 request, 69 assertion, 0 lỗi."),
 (37, "S17.png", 6.2, "Log thật khi chạy máy local (bản sao backend, đã không sửa repo). " + GEN, "req.permissions của user-manager khi gán vai trò."),
 (39, "S18.png", 6.2, "Thí nghiệm chạy thật trên bản sao backend ở máy local. " + GEN, "Bỏ escapeRegex thì q=((( gây 500; khôi phục thì 200."),
 (43, "S19.png", 6.5, "Thí nghiệm chạy thật trên bản online bằng trình duyệt headless (chưa thấy tab Network). Nên tự chụp lại.", "A mất quyền ngay ở thao tác kế tiếp."),
]:
    put_image(T[ti], f"{shots}/{f}", width=w, note=note)
    table_after_caption(T[ti], cap)

# ---------- 7. Kiểm thử ----------
exp = ["401 UNAUTHENTICATED","403 FORBIDDEN","200, meta đúng","200, chỉ bản ghi khớp","400 INVALID_QUERY_PARAMETER",
 "201, có Location, không có passwordHash","409 EMAIL_ALREADY_EXISTS","400, WEAK_PASSWORD","403 PRIVILEGE_ESCALATION",
 "200, các trường khác giữ nguyên","400 FIELD_NOT_ALLOWED","403 SELF_ACTION_FORBIDDEN","204, 204, không trùng",
 "403 PRIVILEGE_ESCALATION","403 ngay sau khi gỡ vai trò","403 FORBIDDEN","204; GET → 404; đăng nhập → 401",
 "404 USER_NOT_FOUND","409 ROLE_CODE_EXISTS","409 SYSTEM_ROLE_PROTECTED","409 ROLE_IN_USE","400 PERMISSION_NOT_FOUND",
 "403 (header X-User-Role không có tác dụng)","400 MALFORMED_JSON"]
for i, e in enumerate(exp):
    set_cell(T[32].cell(1 + i, 2), e)
    set_cell(T[32].cell(1 + i, 3), "Đạt")
put_image(T[31], f"{shots}/newman.png", width=6.2, note="Kết quả chạy newman (dòng lệnh) trên bản online: 38 request, 69 assertion, 0 lỗi — nên chụp lại bằng Postman Collection Runner.") if False else None
fill_box(T[33], ["Đạt toàn bộ T01–T24 (38 request, 69 assertion, 0 lỗi khi chạy newman với baseUrl là backend online)."], draft=False)
set_cell(T[34].cell(0, 0), "Kết quả chạy lệnh (tự động bằng trình duyệt headless, tài khoản member): 403 {\"error\":{\"code\":\"FORBIDDEN\",\"message\":\"Bạn không có quyền thực hiện thao tác này (cần: users:create).\"}}\n(Hãy tự chạy trong Console và chụp ảnh S16.)")
fill_box(T[35], [
 "Đúng như mong đợi: backend trả 403 FORBIDDEN dù người dùng member không có nút trên giao diện.",
 "Điều này cho thấy ẩn nút chỉ cải thiện trải nghiệm; người dùng vẫn gọi API trực tiếp được, nên bảo mật thật phải nằm ở backend (requirePermission ở backend/middleware/auth.js:31).",
])

# ---------- 8. Phân tích (bản nháp) ----------
fill_rows(T[36], [
 ("1", "cors + express.json", "backend/server.js:11-20", "Kiểm tra origin, đọc body JSON"),
 ("2", "authenticate", "backend/middleware/auth.js:6-27", "Đọc Bearer token, verify JWT, nạp user + role từ CSDL, tính req.permissions"),
 ("3", "requirePermission('roles:assign')", "backend/middleware/auth.js:31-38", "Kiểm tra req.permissions có roles:assign, nếu thiếu trả 403"),
 ("4", "loadUser, loadRole", "backend/middleware/loaders.js:6-23", "Nạp người dùng và vai trò đích, sai ID hoặc không có thì 404"),
])
fill_box(T[38], [
 "Với auditor: handler users.js:145 gọi missingPermissions(role.permissions, req.permissions); auditor chỉ có quyền xem mà user-manager đều có nên không thiếu quyền → updateOne với $addToSet → 204.",
 "Với super-admin: request đi qua authenticate, requirePermission, loadUser, loadRole, rồi dừng ở bước kiểm tra chống leo thang (backend/routes/users.js:146-148) và trả 403 PRIVILEGE_ESCALATION, vì super-admin có quyền (ví dụ users:delete) mà user-manager không có.",
])
fill_box(T[40], [
 "Thí nghiệm (b): bỏ escapeRegex (backend/utils/http.js:45, dùng ở backend/routes/users.js:40) rồi gọi GET /users?q=(((.",
 "Kết quả thật khi chạy trên bản sao backend ở máy local: GET /users?q=((( trả 500 INTERNAL_ERROR (ảnh S18); sau khi khôi phục trả 200 với danh sách rỗng. Trong hệ thống thật, lỗ hổng này gây lỗi 500 và cho phép dùng biểu thức phức tạp làm treo truy vấn (ReDoS). Test T01–T24 không có case q=(((, nên không test nào phát hiện.",
])
for p in d.paragraphs:
    if p.text.strip() == "[dán đoạn mã]":
        set_par(p, "// backend/utils/rbac.js:8-13\nasync function isLastSuperAdmin(user) {\n  const sa = await Role.findOne({ code: \"super-admin\" });\n  if (!sa || !user.roles.some((r) => String(r._id || r) === String(sa._id))) return false;\n  const others = await User.countDocuments({ _id: { $ne: user._id }, status: \"active\", roles: sa._id });\n  return others === 0;\n}")
fill_box(T[41], [
 "(1) Lấy role super-admin; nếu user không mang role đó thì không phải super-admin cuối. Nếu có thì đếm những người dùng khác đang active mang role đó; bằng 0 nghĩa là user này là người cuối.",
 "(2) Hàm dùng chung cho khóa, xóa và gỡ vai trò (backend/routes/users.js:117, 132, 160) để BR-05 áp dụng nhất quán. Phiên bản đầu sai ở đâu và commit sửa: [bạn tự điền nếu có].",
])
fill_box(T[42], [
 "401: backend/middleware/auth.js:8 UNAUTHENTICATED, :15 TOKEN_EXPIRED, :16 INVALID_TOKEN, :22 INVALID_TOKEN (người dùng không còn active); backend/routes/auth.js:21 INVALID_CREDENTIALS.",
 "403: backend/middleware/auth.js:35 FORBIDDEN; backend/routes/auth.js:22 ACCOUNT_LOCKED; backend/routes/users.js:78, 148, 159 và routes/roles.js:74, 138 PRIVILEGE_ESCALATION; users.js:116, 131, 156 SELF_ACTION_FORBIDDEN.",
 "Cặp dễ nhầm: thiếu hoặc sai token (401, chưa biết bạn là ai) và đúng token nhưng thiếu permission (403, biết bạn là ai nhưng không cho phép). Token hợp lệ nhưng người dùng đã bị khóa hoặc xóa được coi là 401 INVALID_TOKEN vì phiên không còn hiệu lực.",
])
fill_box(T[44], [
 "backend/middleware/auth.js:21-26: mỗi request nạp lại user và role bằng User.findById(payload.sub).populate('roles'), rồi tính req.permissions từ role hiện tại trong CSDL.",
 "Nếu lưu danh sách quyền trong JWT thì A vẫn dùng được quyền cũ đến khi token hết hạn (tối đa 3600 giây) dù B đã gỡ vai trò. Giải pháp thay thế: thu hồi token hoặc đặt TTL ngắn kèm refresh token. Thí nghiệm hai cửa sổ trên bản online đã chạy thật (ảnh S19): sau khi super-admin gỡ vai trò, thao tác kế tiếp của user-manager nhận 403 FORBIDDEN (cần users:read).",
])
fill_rows(T[45], [
 (None, "Chạy newman báo: expected [ 'Nguyễn Tùng Dương', …(2) ] to deeply equal [ Array(3) ] ở test 'sắp xếp theo fullName' (T03)"),
 (None, "(1) Backend sắp xếp sai; (2) test so sánh theo cách khác với MongoDB"),
 (None, "newman, in danh sách tên trả về và so sánh thủ công"),
 (None, "Test dùng localeCompare (có xét dấu tiếng Việt) còn MongoDB sắp xếp theo mã Unicode nên hai thứ tự khác nhau"),
 (None, "Sửa trong postman/build-collection.js trước khi commit 32653c3 (không có commit riêng)"),
 (None, "Test phải so sánh bằng cùng quy tắc với hệ thống đang kiểm thử"),
])
fill_box(T[46], [
 "Phương án: lưu token ở sessionStorage hay localStorage. Chọn sessionStorage (frontend/index.html:86-87) vì token mất khi đóng tab và ít rủi ro hơn nếu có lỗ hổng XSS.",
 "Đánh đổi: phải đăng nhập lại khi mở tab mới. Sẽ đổi sang cookie HttpOnly nếu có thể chia sẻ domain giữa frontend và backend.",
])
fill_box(T[47], [
 "(1) Origin thật của frontend: https://trungduc1120.github.io. CORS_ORIGINS trên Render = https://trungduc1120.github.io (không phải bí mật).",
 "(2) Backend dùng danh sách trắng ở backend/server.js:11-18: chỉ origin nằm trong danh sách mới được trả header Access-Control-Allow-Origin. Gọi từ origin khác sẽ bị trình duyệt chặn.",
 "(3) Preflight OPTIONS xuất hiện vì request có header Authorization và Content-Type: application/json; backend cho phép các method GET, POST, PUT, PATCH, DELETE và expose header Location.",
])
fill_box(T[48], [
 "Thêm trường faculty vào User và Role gán theo khoa. Sửa authenticate để nạp faculty của người gọi; thêm điều kiện lọc faculty trong backend/routes/users.js (GET /users, loadUser) cho người không phải super-admin.",
 "Quy tắc chống leo thang vẫn giữ; thêm kiểm tra người gọi chỉ được gán/gỡ vai trò cho người cùng khoa. Cần thêm permission hoặc cờ phạm vi (scope) cho role.",
])
fill_box(T[49], [
 "1. Chưa có giới hạn số lần đăng nhập sai (429): thêm rate limit theo email và IP.",
 "2. Frontend dùng Babel biên dịch trong trình duyệt nên tải chậm: build sẵn bằng Vite.",
 "3. Backend gói Free tự ngủ nên request đầu chậm: dùng gói trả phí hoặc ping định kỳ.",
 "4. Token lưu ở sessionStorage dễ bị XSS đánh cắp: chuyển sang cookie HttpOnly và thêm refresh token.",
])

# ---------- 9. Khai báo AI ----------
fill_rows(T[50], [
 ("1", "Claude Code (Sonnet 5.5)", "Sinh mã nguồn backend", "Yêu cầu đọc đề và làm trọn vẹn bài tập", "Sinh toàn bộ backend: models, middleware, routes, utils, seed, cấu hình", "AI tự chạy bộ test newman 69/69; [bạn tự đọc và chạy lại – điền cụ thể]", "backend/*"),
 ("2", "Claude Code (Sonnet 5.5)", "Sinh mã nguồn frontend", "Như trên", "Sinh toàn bộ frontend/index.html (React + Axios)", "AI kiểm thử giao diện bằng trình duyệt headless; [bạn tự chạy lại – điền cụ thể]", "frontend/*"),
 ("3", "Claude Code (Sonnet 5.5)", "Postman, tài liệu, hướng dẫn triển khai, bản nháp báo cáo", "Tạo collection T01–T24, hướng dẫn Atlas/Render/GitHub Pages, điền mẫu báo cáo", "Sinh postman/*, docs/*, README.md, render.yaml, workflow Pages", "[bạn tự kiểm tra – điền cụ thể]", "postman/*, docs/*, .github/*"),
])
fill_box(T[51], [
 "Có. Ban đầu AI hướng dẫn triển khai backend bằng Render Blueprint, nhưng cách này yêu cầu thẻ thanh toán; phải chuyển sang tạo Web Service gói Free. AI cũng từng mô tả sai vị trí gói Free của MongoDB Atlas; phát hiện khi đối chiếu màn hình thực tế (ảnh chụp màn hình).",
], draft=False)

# ---------- Lưu ----------
settings = d.settings.element
uf = OxmlElement("w:updateFields"); uf.set(qn("w:val"), "true"); settings.append(uf)
d.save(out)
print("saved", out)
