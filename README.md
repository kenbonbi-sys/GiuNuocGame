# Giữ Nước

Game thủ thành chơi trên trình duyệt. Dựng nước ban ngày, giữ nước ban đêm.

## Chơi

Cần [Node.js](https://nodejs.org) 22 trở lên.

```
npm install
npm run dev
```

rồi mở http://localhost:3000. Muốn một file chạy riêng, không cần mạng, thì chạy `npm run build` và mở `dist/index.html` bằng Chrome, Edge, Safari hoặc Firefox bản mới.

| Việc | Máy tính | Điện thoại |
|---|---|---|
| Đi | W A S D hoặc phím mũi tên | Kéo bên trái màn hình |
| Nhặt tre, đá, đồng | Lại gần rồi bấm E | Lại gần rồi bấm nút hiện ra |
| Xây | Bấm số, rồi bấm vào ô xanh | Chạm thẻ, rồi chạm ô xanh |
| Nâng cấp, dỡ | Đứng trên công trình bấm E | Chạm vào công trình |
| Gọi đêm tới | T | Bấm vào trống |
| Phép | Giữ Q, E, R, F rồi thả | Kéo nút phép rồi thả |
| Lao ngựa sắt | Phím cách, giữ phím hướng để rẽ | Nút Ngựa Sắt, kéo cần để rẽ |
| Tạm dừng | Esc | Nút ở góc |

## Sửa

```
npm install
npm run dev      # chạy thử ở cổng 3000
npm run check    # kiểm tra kiểu
npm run build    # đóng thành một file dist/index.html, có cả nhạc
npm run build:web  # như trên nhưng để nhạc riêng trong dist-web/, dùng khi đưa lên mạng
node tools/intro-video.mjs video/giu-nuoc-intro.mp4   # xuất đoạn phim mở đầu ra mp4 (cần npm run dev đang chạy)
python tools/loop.py   # cắt nhạc gốc trong audio-src/ thành vòng lặp
python tools/poem.py   # ghép giọng đọc thơ với nhạc nền
node tools/play.ts 5 .5   # cho máy tự chơi 5 ván để đo độ khó
node tools/people.ts 8 1  # như trên, nhưng với người chơi yếu hơn; số cuối là đêm bắt đầu
node tools/fuzz.ts 14     # cho máy phá 14 ván để tìm lỗi luật chơi
node tools/hands.mjs http://localhost:3000/ .shots/t touch 390x844   # bấm thật ngày 1 và đêm 1 (key hoặc touch)
node tools/perf.mjs http://localhost:3000/ 390x844 4 5 --mobile      # đo độ mượt khi máy chậm đi 4 lần
node tools/voice.mjs   # bấm Bắt đầu ba lần liền, đo xem lần nào cũng có giọng đọc và khớp chữ
node tools/opens.mjs   # nhạc có tự phát khi mở trang không, và nếu bị chặn thì có lên ở cú bấm đầu tiên không
node tools/hitch.mjs http://localhost:3000/ 390x844 3 4   # liệt kê từng khung bị khựng và lý do, với CPU chậm đi 4 lần
node tools/gpu.mjs http://localhost:3000/ 1920x1080 1      # mỗi bước vẽ tốn bao lâu; thêm --soft để giả lập máy rất yếu
node tools/cpu.mjs http://localhost:3000/ 390x844 3 trum    # script tốn thời gian vào đâu
node tools/pace.ts     # bộ tự chỉnh độ nét có đứng yên đúng mức trên nhiều loại máy không
node tools/look.mjs http://localhost:3000/ .shots/look/moi  # chụp các cảnh cố định; python tools/look.py <cũ> <mới> để so từng điểm ảnh
node tools/pictures.mjs   # chụp lại hình nhỏ trên thẻ khi đổi mô hình
```

Shader sai thì game chỉ đen màn hình chứ không báo gì, để trang mở nhanh hơn. Thêm `?shader` vào địa chỉ thì lỗi và cảnh báo hiện ở console.

Con số cân bằng nằm ở `src/core/data.ts` và `src/sim/nights.ts`. Làng dựng sẵn và phần cả làng góp thêm sau một đêm thua nằm ở `src/sim/village.ts`. Đoạn phim mở đầu nằm ở `src/game/film.ts`. Ý tưởng và lý do nằm ở `docs/THIET-KE.md`.

Kho này có hai game: Giữ Nước ở `index.html` và Loa Thành ở `loa.html` (mã trong `src/loa`, mô tả ở `docs/LOA-THANH.md`). Vercel đóng gói cả hai bằng `node tools/site.mjs`: trang đầu (`home.html`) để chọn game, Giữ Nước ở `/giu-nuoc.html`, Loa Thành ở `/loa.html`. Khi màn mở đầu đổi thì chạy `node tools/home-pictures.mjs` để chụp lại ảnh cho trang chọn.

Các công cụ thử nghiệm `.mjs` cần Chrome cài ở chỗ mặc định trên Windows; `loop.py` và `poem.py` cần Python, numpy và ffmpeg.

Nhạc và giọng đọc làm bằng ElevenLabs. Phép Xích Trống Đồng lấy ý từ Eteru VFX của SunneV.
