# Prompt: Loa Thành, thế giới sống nhiều người cùng dựng

Viết lại từ lời yêu cầu ngày 27/12/2026: *"nó sẽ khó theo từng thời kỳ, không khó theo ngày… giặc lâu lâu qua đánh, người đưa tin báo cho mình… nhiều người cùng xây dựng cái đế chế này… giống Minecraft, tạo world 1, chán thì đổi world… lưu DB trên Supabase."*

Số ghi *(khởi điểm)* là số để chỉnh sau khi chơi thử, không phải số chốt.

---

## 1. Vai trò và mục tiêu

Bạn là kỹ sư game cấp cao kiêm người thiết kế hệ thống, làm tiếp trên code Loa Thành đang có (three.js, TypeScript, Vite, luật chơi chạy được trong Node thuần).

**Mục tiêu:** đổi Loa Thành từ một ván mười ngày, càng ngày càng khó, thành một **thế giới bền vững (persistent world)** nhiều người cùng dựng. Thời gian trôi liên tục. Giặc đánh theo tình thế chứ không theo số ngày. Độ khó tăng theo **thời kỳ lịch sử**. Mỗi thế giới là một bản lưu riêng trên Supabase, tạo mới hay đổi qua lại lúc nào cũng được.

## 2. Dịch ý sang thuật ngữ

| Bạn nói | Thuật ngữ | Nghĩa khi làm |
|---|---|---|
| Khó theo từng thời kỳ, không khó theo ngày | **Era-based progression**, bỏ day-based scaling | Sức giặc nằm trong một khoảng cố định của thời kỳ. Qua thời kỳ mới thì mới lên bậc |
| Lâu lâu nó qua đánh, không lúc nào cũng khó | **AI Director**, stochastic raid scheduler | Một bộ điều phối chọn lúc đánh và cỡ trận: đa số nhỏ, thỉnh thoảng rất lớn, giữa hai trận có lúc yên |
| Người đưa tin báo giặc sắp đánh | **Intel system**, telegraphing | Tin đến trước giờ đánh. Có đồn và trạm gác thì biết sớm hơn, rõ hơn |
| Giặc bất ngờ đánh qua | **Ambush event** | Không có tin báo, nhưng cỡ trận bị giới hạn để không ai mất thành oan |
| Không dựa vào ngày đêm nữa | **Decoupled world clock** | Ngày đêm vẫn quay, nhưng không còn là đồng hồ hẹn giờ của giặc |
| Tối không dọn xác kịp thì vẫn như cũ | Giữ **corpse loop** | Xác chưa đốt thì đêm sống dậy, đốt lúc nào cũng được |
| Real time all days | **Continuous simulation** | Không còn màn "Hết ngày", không còn bấm sang ngày. Vào ra lúc nào cũng được |
| Nhiều người cùng xây đế chế | **Co-op persistent multiplayer**, drop-in/drop-out | Chung thành, chung kho. Mỗi người một nhân vật riêng được nhớ lại |
| Tạo world 1, chán thì đổi world | **World instances**, world presets | Danh sách thế giới. Mỗi thế giới có hạt giống, luật và thời kỳ bắt đầu riêng |
| Phải có database, lưu ở Supabase | **Cloud save**, Postgres + Auth + RLS | Bản lưu nằm trên mạng, mở máy nào cũng chơi tiếp |

## 3. Nhịp của thế giới

### 3.1 Đồng hồ

- Một ngày trong game dài 20 phút thật *(khởi điểm)*: ngày 13, chiều 2, đêm 4, rạng đông 1. Hiện nay một vòng khoảng 8 phút.
- Bộ đếm ngày chỉ còn để kể chuyện ("năm thứ mấy"), không đi vào công thức sức giặc nào.
- Lúa, luyện quân, cây mọc lại, dân sửa nhà đều tính theo thời gian trôi, không đợi rạng đông.

### 3.2 Bộ điều phối giặc

Mỗi cuộc đánh là một thực thể có vòng đời:

`yên → phong thanh → tuyên chiến → hành quân → công thành → rút hoặc tan → yên`

- **Khoảng cách giữa hai cuộc:** ngẫu nhiên, trung bình 35 phút *(khởi điểm)*. Không bao giờ dưới 12 phút, không bao giờ quá 75 phút.
- **Giờ đánh:** bất kỳ khung giờ nào. Sáng và chiều hay gặp hơn, đánh đêm thì hiếm và đáng sợ hơn vì trùng lúc xác dậy.
- **Cỡ trận:** 60% toán nhỏ, 30% trận vừa, 10% đại chiến. Không tăng theo ngày.
- **Ngân sách sức mạnh:** `mốc thời kỳ × hệ số cỡ trận × số người đang chơi × dao động ±25%`. Hệ số người chơi tăng chậm hơn số người, để thêm bạn thì luôn có lợi.
- **Van an toàn:** vừa thua to thì được yên lâu hơn. Đang có người mới vào thì không mở trận trong 3 phút đầu.
- **Giặc đi thật trên bản đồ:** đoàn quân có vị trí và giờ tới, có thể ra chặn giữa đường.
- Bộ điều phối phải **tất định theo hạt giống** (deterministic, seeded RNG) để bot chạy lại được.

### 3.3 Người đưa tin

| Tin | Biết trước | Nội dung |
|---|---|---|
| Phong thanh | 8 tới 14 phút | "Phía bắc có khói lạ". Chưa rõ cỡ, chưa rõ giờ |
| Tuyên chiến | 4 tới 10 phút | Ai đánh, từ cửa nào, chừng bao nhiêu, bao giờ tới |
| Bất ngờ | 0 tới 40 giây | Tù và báo động khi giặc đã trong tầm mắt |

- Người đưa tin là **người thật trong game**: phi ngựa từ hướng có giặc về tới lửa thiêng rồi mới báo. Mọi người trong thế giới đều nghe, kể cả ai đang ở xa.
- **Đồn ở hướng giặc tới** cho biết sớm hơn và rõ quân số. Đây là lý do mới để dựng đồn.
- **Đại chiến luôn được tuyên chiến trước ít nhất 8 phút.** Trận bất ngờ không vượt quá 40% ngân sách của trận vừa.
- Tin quan trọng vào cả biên niên sử để người vào sau đọc lại.

### 3.4 Lúc yên phải có việc

Hiện nay phần lớn tiền đến từ xác giặc, mà giặc tới mỗi ngày. Khi giặc thưa đi, kinh tế sẽ đói nếu không bù. Bắt buộc:

- Thuế theo dân và địa bàn, hàng từ đồn, chợ với các vùng đã tới.
- Dẹp trại giặc và ổ thú là nguồn tiền chủ động.
- **Tiêu chí:** thu nhập mỗi giờ chơi lệch không quá 20% so với bản mười ngày ở cùng cấp lửa thiêng.

### 3.5 Mất thành

**Đã chốt với chủ dự án:** không bao giờ thua hẳn. Một thế giới chỉ mất khi chính người chơi xóa nó. Lửa tắt thì giặc lấy một phần kho, vài nhà sập, lửa lùi một bậc, rồi yên một lúc. Dù bị chiếm hết, sập hết, kho trống, vẫn luôn nhóm lại lửa bằng ít củi và đá nhặt tay để làm lại từ đầu trong chính thế giới đó. Lửa chưa nhóm lại thì giặc không tới.

## 4. Các thời kỳ

Độ khó, giặc, vũ khí và nhà cửa đổi theo thời kỳ. Trong một thời kỳ sức giặc không leo thang.

| Thời kỳ | Giặc | Đồ mới của ta |
|---|---|---|
| 1. Âu Lạc | Triệu Đà | Nỏ, lũy đất |
| 2. Hai Bà Trưng, Bà Triệu | Đông Hán, Đông Ngô | Trống trận, voi |
| 3. Vạn Xuân, Ngô Quyền | Lương, Nam Hán | Thuyền chiến, cọc sông |
| 4. Đinh, Tiền Lê, Lý | Tống | Phòng tuyến sông, máy bắn đá |
| 5. Trần | Nguyên Mông (**đã có đủ hình và tướng**) | Quân thủy, ngựa |
| 6. Lam Sơn | Minh | Súng thần cơ, hỏa hổ |
| 7. Tây Sơn | Xiêm, Thanh | Súng tay, đại bác, tượng binh |
| 8. Kháng Pháp | Pháp | Súng trường, pháo dã chiến |
| 9. Kháng Mỹ | Mỹ | Xe tăng, trực thăng, tên lửa |

- **Qua thời kỳ do người chơi chọn:** đủ điều kiện (cấp lửa, số tướng, địa bàn) thì khởi **trận định mệnh** của thời kỳ đó. Thắng thì sang trang, thua thì ở lại dựng thêm.
- Danh tướng vẫn quy tụ từ mọi thời như hiện nay. Nhà và vũ khí đang có được xếp lại vào đúng thời kỳ; kiểu Mười ngày giữ thành thì giữ như cũ.
- Thời kỳ là **dữ liệu, không phải code**: một bảng khai báo gồm giặc, ngân sách, nhà, vũ khí, nhạc. Thêm thời kỳ mới không phải sửa luật lõi.
- Thời kỳ 8 và 9 cần cách đánh khác hẳn (bắn xa, máy bay, công sự), nên là phần làm sau cùng. Trận đánh, tên người và số liệu mọi thời kỳ phải có người rành sử soát.

## 5. Thế giới: tạo, chọn, đổi

- Màn đầu là **danh sách thế giới của tôi**: tên, ảnh nhỏ, thời kỳ, ai đang ở trong, chơi lần cuối khi nào.
- **Tạo mới:** đặt tên, chọn kiểu, chọn thời kỳ bắt đầu, hạt giống tùy chọn.
- **Mời bạn:** một mã hoặc một link. Vào rồi thì thế giới nằm luôn trong danh sách của người đó.
- **Quyền:** chủ thế giới (đổi luật, mời ra, xóa) và thành viên (xây, đánh, dùng kho). Dỡ nhà lớn cần chủ hoặc người đã xây.

| Kiểu thế giới | Khác gì |
|---|---|
| Lập quốc | Tay trắng, giặc theo mức thường. Mặc định |
| Thái bình | Giặc thưa và nhỏ, chủ yếu xây và đi |
| Biên ải | Giặc dày, nhiều trận bất ngờ, thưởng cao |
| Mười ngày giữ thành | Đúng luật hiện nay, giữ lại nguyên vẹn |

## 6. Kiến trúc

### 6.1 Điều phải hiểu đúng về Supabase

**Supabase là nơi lưu và nơi hẹn gặp, không phải máy chủ chạy trận đánh.** Trận đánh tính 30 lần mỗi giây với hàng nghìn giặc. Edge Function của Supabase chỉ được 2 giây CPU mỗi lần chạy. Realtime bản miễn phí chỉ cho 100 tin mỗi giây cho cả dự án, trong khi chơi hai người hiện nay đã gửi khoảng 40 tin mỗi giây.

| Việc | Ai làm |
|---|---|
| Chạy luật chơi (authoritative simulation) | Máy của một người trong thế giới, gọi là **chủ phiên (host)** |
| Truyền trận đánh giữa các máy | WebRTC như hiện nay, không đi qua Supabase |
| Tài khoản, danh sách thế giới, bản lưu, quyền | Supabase Auth + Postgres + RLS |
| Ai đang ở trong, tìm nhau để nối máy | Supabase Realtime (Presence, Broadcast), kênh riêng tư |

### 6.2 Thuê quyền chủ phiên (lease) và chuyển chủ (host migration)

Đây là phần dễ sai nhất và phải làm đúng ngay từ đầu, nếu không hai máy cùng ghi sẽ làm hỏng thế giới.

1. Người đầu tiên vào thế giới xin quyền chủ phiên bằng một lệnh nguyên tử trong Postgres. Quyền có hạn 45 giây, gia hạn mỗi 15 giây.
2. Mỗi lần đổi chủ, số hiệu phiên (**fencing token**) tăng một. Bản lưu ghi bằng số hiệu cũ bị từ chối.
3. Chủ phiên thoát: lưu lần cuối, nhả quyền, người kế tiếp nhận và nạp bản lưu. Mọi người thấy màn chờ ngắn, không văng ra ngoài.
4. Chủ phiên rớt mạng: hết hạn thì người khác nhận. Mất nhiều nhất khoảng thời gian từ lần lưu trước.
5. Không còn ai thì **thế giới ngủ**. Lần mở sau tính bù phần yên bình (lúa, luyện quân, cây) tối đa 8 giờ, và không có trận nào xảy ra lúc vắng người.

### 6.3 Bản lưu

- Đo được ngày 27/12/2026: một thành ngày 10 nặng 146 KB, nén còn 32 KB. Hai phần ba là cây và đá, sinh lại được từ hạt giống, nên chỉ lưu phần đã đổi.
- Tự lưu mỗi 60 giây, sau mỗi trận, và khi có người ra vào. Giữ 10 bản gần nhất để quay lại được.
- Có số phiên bản luật và bước nâng cấp bản lưu (**schema migration**). Bản lưu cũ trên máy đưa lên thành một thế giới được.
- Mất mạng Supabase thì vẫn chơi tiếp, giữ bản lưu trên máy và đẩy lên sau. Chơi một mình không cần tài khoản.

### 6.4 Bảng dữ liệu

| Bảng | Giữ gì |
|---|---|
| `profiles` | Người chơi: tên hiển thị |
| `worlds` | Tên, chủ, hạt giống, kiểu, thời kỳ, phiên bản luật, lần chơi cuối |
| `world_members` | Ai thuộc thế giới nào, quyền gì, nhân vật của họ ở đó |
| `world_snapshots` | Bản lưu nén, số thứ tự, số hiệu phiên |
| `world_leases` | Ai đang là chủ phiên, hết hạn khi nào, số hiệu phiên |
| `world_chronicle` | Biên niên sử: trận nào, ai xây gì, ai thắng |

Bảo mật bắt buộc:

- Bật RLS trên mọi bảng. Chỉ thành viên đọc được thế giới của mình. Điều kiện phải là *là thành viên*, không chỉ *đã đăng nhập*, vì khách ẩn danh cũng mang vai trò `authenticated`.
- Vào bằng mã, xin quyền chủ phiên và ghi bản lưu đều qua hàm trong Postgres có kiểm `auth.uid()`, đặt ở schema không mở ra ngoài. Không cho đọc cột mã mời trực tiếp.
- Trình duyệt chỉ giữ publishable key. Secret key không bao giờ vào code trang.
- Đăng nhập ẩn danh để bấm là chơi, sau đó gắn email nếu muốn giữ lâu. Bật CAPTCHA cho đăng nhập ẩn danh.

### 6.5 Chi phí Supabase (tra ngày 27/12/2026)

| | Miễn phí | Pro, từ 25 USD mỗi tháng |
|---|---|---|
| Database | 500 MB, đủ cho trên 1.000 thế giới | 8 GB |
| Tải ra mỗi tháng | 5 GB | 250 GB |
| Để không 1 tuần | **Dự án bị tạm dừng** | Không |
| Sao lưu tự động | Không có | 7 ngày |

Bắt đầu bằng bản miễn phí. Mời người ngoài vào chơi thật thì lên Pro.

## 7. Ràng buộc

- Giữ hình ảnh, cách đánh, danh tướng, trại luyện binh, đồn, ngựa, thuyền.
- Không khựng: giữ mức mượt hiện nay với 2.000 giặc trên máy yếu gấp 4 lần.
- Luật chơi vẫn chạy trong Node thuần, không phụ thuộc trình duyệt hay Supabase. Phần lưu nằm sau một giao diện (`WorldStore`) để thử bằng kho giả.
- Chữ trong game ngắn, ấm, tiếng Việt. Không thêm dòng chỉ dẫn dài dòng.
- Giữ Nước không bị ảnh hưởng.

## 8. Chỗ phải sửa trong code

| Phần | Hiện nay | Sẽ thành |
|---|---|---|
| `sim/days.ts` | Pha nối tiếp, kịch bản 10 ngày | `sim/clock.ts` (đồng hồ) và `sim/director.ts` (bộ điều phối). Kịch bản cũ thành một kiểu thế giới |
| `s.phase` | Khoảng 120 chỗ đọc | Tách hai câu hỏi: *đang ngày hay đêm* và *đang có trận hay không* |
| `s.day` trong ổ thú, cây mọc lại | Đếm ngày | Đếm giờ của thế giới |
| `net/home.ts`, `net/far.ts`, `view/people.ts` | Viết cho đúng một người bạn (`pals[0]`) | Danh sách người chơi, 4 người trước |
| `Land.shut` | Chơi chung thì nhốt trong Cổ Loa | Mở cả nước cho mọi người |
| `game.ts`, `store.ts` | Một bản lưu trên máy | Danh sách thế giới, `WorldStore` |

## 9. Các giai đoạn

Mỗi giai đoạn tự chơi được và đưa lên trang được.

1. **Nhịp sống mới.** Đồng hồ liên tục, bộ điều phối giặc, người đưa tin, thu nhập lúc yên. Chơi một mình, lưu trên máy.
   *Xong khi:* bot chơi 20 thế giới, mỗi thế giới 5 giờ trong game; sức giặc không có xu hướng tăng theo thời gian; mọi đại chiến đều báo trước ít nhất 8 phút; thu nhập đạt mục 3.4; kiểu Mười ngày giữ thành ra kết quả y như bây giờ.
   *Đã làm:* đồng hồ, bộ điều phối và người đưa tin nằm ở `core/life.ts` (số), `sim/director.ts` (rút trận từ hạt giống), `sim/life.ts` (vòng đời trận, thuế, lửa tắt). Ba câu hỏi *đang có trận, xác có dậy không, có xác phải gom không* là hàm trong `core/life.ts`, thay cho việc đọc `s.phase`. Mỗi 8 phút là một nhịp: thu thuế, lúa chín, cây mọc, nhà tự vá. Khi chưa có thời kỳ lịch sử (giai đoạn 4) thì **bậc lửa thiêng là thời kỳ**: từ bậc 3, nâng lửa là giặc kéo đại quân tới sau 10 phút, đánh lui rồi mới nâng tiếp được. Danh sách thế giới và màn tạo mới đã có, lưu trên máy qua giao diện `WorldStore` trong `worlds.ts`.
   *Chưa làm:* ra chặn đoàn quân giữa đường (mới thấy trên bản đồ); yên 3 phút khi có người mới vào (để giai đoạn 3).
2. **Danh sách thế giới trên Supabase.** Tạo, chọn, đổi, lưu tự động, chơi tiếp ở máy khác.
   *Xong khi:* hai trình duyệt khác nhau mở cùng một thế giới đúng chỗ đã dừng; người ngoài không đọc được thế giới không phải của mình (có bài thử RLS); rút mạng giữa chừng không mất quá 60 giây.
   *Đã làm:* bảng, quyền và hàm nằm ở `supabase/migrations/` (schema `loa` không mở ra ngoài, trang chỉ gọi được các hàm `tg_*`). `net/cloud.ts` là đường dây tới Supabase, `net/sky.ts` là kho thế giới: máy giữ trước, mạng giữ sau. Mỗi lúc chỉ một máy ghi (chỗ ngồi 45 giây, số lượt tăng dần). Hai máy cùng chơi tiếp từ một chỗ thì bản đi sau tách thành thế giới riêng, không bản nào bị bỏ. Máy khác vào bằng mã hoặc link. Địa chỉ dự án (GiuNuocGame, vùng Sydney) và publishable key đặt ở `net/place.ts`; để trống thì game chạy như trước, chỉ lưu trên máy. Migration đã áp dụng ngày 28/12/2026, thử trên dự án thật bằng `tools/loa/sky-real.ts`: 900 lượt tranh chỗ, sáu máy cùng lúc, không lần nào hai máy cùng được.
   *Khác thiết kế ban đầu:* chưa có bảng `profiles` và `world_chronicle` (giai đoạn 3 mới dùng); bản lưu vẫn là cả thành, 32 KB nén, chưa tách phần sinh lại được từ hạt giống; chưa tính bù lúc thế giới ngủ; chưa gắn email.
3. **Cả nhóm cùng dựng.** Bốn người, cả nước, vào ra tự do, chuyển chủ phiên.
   *Xong khi:* tắt máy chủ phiên giữa trận, ba người còn lại chơi tiếp trong 60 giây; hai máy tranh quyền 1.000 lần không lần nào cả hai cùng ghi được.
4. **Thời kỳ.** Khung dữ liệu thời kỳ, bắt đầu với thời Trần đã có và thêm Âu Lạc, Lam Sơn. Sau đó thêm dần.
   *Xong khi:* thêm một thời kỳ chỉ cần thêm dữ liệu và hình, không sửa luật lõi.
5. **Hiện đại.** Kháng Pháp, kháng Mỹ, xe tăng, trực thăng. Chỉ làm khi bạn quyết.
6. **Máy chủ riêng.** Thế giới chạy suốt ngày đêm kể cả khi không ai ở trong, trên 8 người. Cần thuê máy hằng tháng, ngoài Supabase. Chỉ làm khi bạn quyết.

## 10. Không làm lúc này

Người lạ ghép ngẫu nhiên, đánh nhau giữa các thế giới, mua bán bằng tiền thật, chống gian lận chặt. Chủ phiên là bạn bè nên được tin.

## 11. Bạn cần quyết

Chưa trả lời thì tôi làm theo mặc định.

1. **Khi không ai ở trong thì sao?** *Mặc định:* thế giới ngủ, không ai bị đánh lúc vắng. Muốn giặc đánh cả lúc vắng người thì cần giai đoạn 6.
2. **Lửa tắt thì sao?** *Đã chốt:* không bao giờ mất thế giới, luôn dựng lại được.
3. **Có đi tới thời hiện đại không?** *Mặc định:* để sau cùng, làm chắc các thời kỳ cổ trước.

## Rủi ro

- Đường WebRTC hiện chưa có trạm trung chuyển (TURN). Vài mạng công ty hoặc 4G sẽ không nối được. Muốn chắc thì cần thuê dịch vụ này.
- Máy chủ phiên yếu thì cả nhóm chậm. Bộ tự giữ nhịp đã có giúp một phần.
- Chủ phiên gửi hình trận cho từng người, nên bốn người cần đường gửi lên khoảng 3 Mbit mỗi giây khi đông giặc. Đây là lý do dừng ở 4 người trước giai đoạn 6.
- Tách `s.phase` đụng gần hết giao diện, nhạc và ánh sáng. Làm trên nhánh riêng, bản đang chơi giữ nguyên tới khi thử xong.
