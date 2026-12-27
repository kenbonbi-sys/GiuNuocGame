# Prompt: Loa Thành trên bản đồ nước Việt

Viết lại từ lời yêu cầu ngày 27/12/2026: *"gần như MMO vô hạn… không giới hạn trong một cái map, đi tới đâu có cảnh tới đó, quái cũng spawn tới đó, tùy vào địa bàn của mình… theo cái map Việt Nam, nước Đại Việt."*

## Một câu

Biến Loa Thành từ một hòn đảo 256 × 256 thành một thế giới liền mạch mang hình nước Việt: đi bộ từ Cổ Loa ra biển, lên Chi Lăng, vào tới Tây Sơn mà không gặp màn chờ hay bức tường nào. Càng xa địa bàn của mình thì càng nguy hiểm.

## Tôi hiểu yêu cầu như sau

| Bạn nói | Nghĩa khi làm |
|---|---|
| Không giới hạn trong một map | Thế giới chia ô, chỉ giữ các ô quanh người chơi. Không có biên, trừ biển sâu và rìa đất nước |
| Đi tới đâu có cảnh tới đó | Đất, sông, cây, cỏ sinh ra trước khi lọt vào màn hình. Cùng một chỗ luôn ra cùng một cảnh |
| Quái spawn tới đó | Mỗi vùng có loại quái và mật độ riêng, sinh ngoài tầm mắt, xa thì gỡ đi |
| Tùy địa bàn của mình | Quanh lửa thiêng là đất mình: yên và có dân. Ra ngoài thì mạnh dần theo khoảng cách |
| Map Việt Nam, Đại Việt | Bờ biển, sông lớn, núi đồi lấy từ địa lý thật, thu nhỏ. Địa danh và danh tướng đặt đúng quê |
| Gần như MMO | **Giả định:** cảm giác thế giới lớn, chơi cùng 2 rồi 4 người bạn. Chưa phải máy chủ chung cho hàng nghìn người lạ, xem giai đoạn 6 |

## Kích thước

- Tỉ lệ 1:200. Bắc vào Nam khoảng 1.650 km, thành khoảng 8.250 đơn vị. Chạy bộ (6,4 đơn vị/giây) hết chừng 21 phút.
- Chỗ hẹp nhất ở Quảng Bình khoảng 50 km, thành 250 đơn vị, bằng cả bản đồ hiện nay. Hà Nội ra Hải Phòng đi bộ hơn một phút.
- Tổng diện tích đất gấp khoảng 125 lần bây giờ.

## Ràng buộc

- Giữ phong cách hình, cách đánh, xây thành, gom xác, xác dậy ban đêm. Ngày đầu tay trắng ở Cổ Loa vẫn như hiện nay.
- Không khựng khi đi: việc sinh đất chạy ngoài luồng chính, mỗi khung hình không tốn thêm quá 1 ms. Bộ nhớ không tăng theo quãng đường.
- 2.000 tên giặc vẫn mượt. Không biên dịch shader lúc đang chơi.
- Bản lưu cũ phải mở được, hoặc được báo rõ trước khi thay.
- Giữ Nước không bị ảnh hưởng.
- Bản đồ toàn cảnh vẽ đủ cả Hoàng Sa và Trường Sa.

## Cách làm trong code

- **Cổ Loa giữ nguyên, đất nước bọc ngoài.** Ô vuông 256×256 của Cổ Loa (lưới, đường giặc đi, công trình, bản lưu) không đổi. Vùng nước quanh nó là sông Hồng, có năm con đê đi ra. Nhờ vậy bản lưu cũ vẫn mở được và cân bằng trận đánh không đổi.
- **Ngoài đó đất là một hàm.** `sim/world.ts` tính độ cao và loại đất từng mảnh 32×32 đơn vị từ bản đồ viết tay trong `core/viet.ts` (bờ biển, biên giới, sông, núi, địa danh) cộng nhiễu. Không tải dữ liệu địa lý nào. Chỉ lưu thứ người chơi đã đổi (`State.cut`).
- **Hình là cửa sổ 8×8 mảnh trượt theo camera** (`view/ground.ts`), mỗi khung hình thay nhiều nhất một mảnh. Cây và đá gom được do `sim/roam.ts` đưa vào khi tới gần.
- **Chưa làm ở giai đoạn 1:** xây ngoài ô Cổ Loa; hai người chơi chung ra khỏi Cổ Loa (`Land.shut`, giai đoạn 5 sẽ mở).
- **Luật chạy ba mức:** quanh người chơi chạy đủ; thành nhà khi vắng chủ thì tính gọn từng nhịp; nơi khác đứng yên.
- **Quân Nguyên** vẫn kéo tới thành nhà theo ngày. Khi chủ đi xa thì có tù và báo động và chỉ đường về.

## Các giai đoạn

Mỗi giai đoạn tự chơi được, đo được, và đưa lên trang được.

1. **Đi không gặp tường.** Đất Việt Nam thu nhỏ, sinh theo bước chân, đi từ Cổ Loa ra biển. Lối chơi ở thành nhà giữ nguyên.
   *Xong khi:* bot chạy thẳng 10 phút qua đồng bằng, núi, sông, biển; không khung hình nào quá 33 ms trên máy này; quay lại đúng cảnh cũ; bộ nhớ đi ngang.
2. **Địa bàn và quái.** Vùng an toàn quanh lửa nở theo cấp lửa. Mỗi vùng có quái riêng, trại giặc, nấm mộ thức dậy ban đêm. Phá trại thì vùng đó yên một thời gian.
   *Xong khi:* đi 1 phút theo hướng nào cũng gặp chuyện; đứng trong thành không bị quái lang thang.
   *Đã làm:* mỗi ô 64×64 đơn vị có một ổ hoặc không, luôn cố định (`sim/lairs.ts`). Rừng và núi có sói, cọp; tre và đồng có lợn rừng, trại giặc, bãi tha ma; đầm và bãi có cá sấu. Càng xa Cổ Loa càng đông và khoẻ. Dẹp xong thì được thưởng, vùng đó yên 2 đến 4 ngày. Địa bàn theo cấp lửa: cấp 1 tới bờ sông, rồi 165, 210, 265, 330 đơn vị; có cờ đỏ cắm dọc ranh giới. Trận đánh ở thành không đổi.
3. **Non nước và danh tướng.** Bản đồ mở dần theo bước chân. Địa danh thật, và mỗi tướng đợi ở quê mình (bảng dưới).
   *Đã làm:* 4 người thuộc vùng Cổ Loa (Cao Lỗ, hai Bà Trưng, Lý Thường Kiệt) đợi trong thành, 16 người đợi ở quê (`HOMES` trong `core/viet.ts`, cần người rành sử soát lại). Bản đồ (phím M) phủ sương, đi tới đâu hiện tới đó, có Hoàng Sa và Trường Sa. Ngựa trạm: nơi có tên đã tới thì phi ngựa tới được, từ lửa Cổ Loa hoặc từ trạm khác; ở đâu cũng về nhà được. Ở ngoài Cổ Loa buổi sáng trôi chậm (0,4 lần) để đi rước tướng không bị thiệt. Người rước từ xa về có cấp cao hơn.
4. **Đi xa và mở đất.** Ngựa, thuyền; dựng đồn nhỏ ở vùng khác, về nhà nhanh giữa các đồn.
   *Đã làm:* **Ngựa** mua ở trạm bất kỳ (40 tiền, 20 lúa), phím N lên xuống, nhanh gần gấp đôi, danh tướng đi theo cũng cưỡi ngựa; đánh thì tự xuống ngựa. **Thuyền** đóng ở bờ nước (40 tre, 20 gỗ, 10 cỏ tranh), đứng trước nước bấm N hoặc E; ra khơi thì căng buồm chạy nhanh, tì vào bờ thì tự lên bờ (`sim/boat.ts`). Có đảo thật để ghé: Cát Bà, Lý Sơn, Côn Đảo, Phú Quốc, Hoàng Sa, Trường Sa (`ISLETS` trong `core/viet.ts`), mỗi đảo một bia và cờ. **Đồn** (`sim/forts.ts`) chỉ dựng ngoài Cổ Loa, từ lửa bậc 2; quanh đồn 72, 100, 135 đơn vị là địa bàn của mình; mỗi sáng góp hàng theo đất quanh đó; có chòi nỏ, chỗ lành vết thương và ngựa trạm. Lửa bậc 2, 3, 4, 5 giữ được 1, 2, 4, 6 đồn. Phải dẹp ổ quái gần đó trước.
   *Chưa làm:* giặc đánh đồn; thuyền khi chơi chung (ngựa thì được, trong Cổ Loa).
5. **Chơi chung trên bản đồ lớn.** Hai rồi bốn người, mỗi người một nơi, vẫn chung thành và chung kho.
6. **MMO thật (chỉ làm khi bạn quyết).** Nhiều người lạ chung một thế giới luôn chạy. Cần máy chủ riêng, tài khoản, chống gian lận và tiền thuê hằng tháng.

## Danh tướng về đúng quê

Cần soát lại với sách sử trước khi đưa vào game.

| Vùng | Ai |
|---|---|
| Cổ Loa, Thăng Long | Cao Lỗ, Lý Thường Kiệt |
| Mê Linh, Đường Lâm | Trưng Trắc, Trưng Nhị, Phùng Hưng, Ngô Quyền |
| Vạn Kiếp, Côn Sơn, Hải Dương | Trần Hưng Đạo, Nguyễn Trãi, Yết Kiêu |
| Dạ Trạch, Phù Ủng (Hưng Yên), Thiên Trường | Triệu Quang Phục, Phạm Ngũ Lão, Trần Quốc Toản, Trần Bình Trọng |
| Hoa Lư | Đinh Bộ Lĩnh, Lê Hoàn |
| Núi Nưa, Lam Sơn (Thanh Hóa) | Bà Triệu, Lê Lợi |
| Nghệ An | Mai Thúc Loan |
| Tây Sơn (Bình Định) | Nguyễn Huệ, Bùi Thị Xuân |

Gần Cổ Loa có sẵn mười mấy người, nên người mới không phải đi xa. Tây Sơn là phần thưởng cho ai đi hết nước.

## Rủi ro cần biết trước

- Giai đoạn 1 đụng vào khoảng 20 file lõi. Phải làm trên nhánh riêng, bản đang chơi giữ nguyên tới khi thử xong.
