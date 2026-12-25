# Giữ Nước: bản ghi thiết kế

Game thủ thành chơi trên trình duyệt. Ban ngày nhặt đồ dựng làng, ban đêm giữ làng trước con nước và quân Thủy Tinh. Một ván năm đêm, khoảng 15 tới 20 phút.

"Nước" trong tên game có hai nghĩa: con nước, và đất nước.

## Cái lõi

Cả game xoay quanh **con nước lên xuống**, vì đó là thứ các game cùng thể loại không có.

- Nước lên thì quái bơi, đi nhanh, tên bắn xuống nước yếu hẳn. Công trình ở thấp bị ngập, pháo ướt thuốc không bắn được.
- Quái bơi theo chỗ nước sâu, tức là theo ba lòng sông. Đó là chỗ nên cắm cọc.
- Nước rút thì dòng chảy kéo quái lại, rồi quái mắc cạn, chậm và dễ hạ. Bãi cọc cắm sẵn đâm lên đúng lúc đó, y như trận Bạch Đằng.
- Biết trước con nước đêm nay, người chơi quyết định: đắp đất cho cao, hay để ngập mà đặt cọc.
- Ô bị ngập sáng ra có phù sa, tre đá mọc dày hơn, ruộng được gấp đôi lúa. Vì vậy lũ vừa là thứ phải chống, vừa là thứ nuôi làng.

Mẹo hay nhất trong game là dùng phép Nâng Núi ngay trên bãi cọc đang ngập: đất trồi lên, quái mắc cạn, cọc đâm liền mà không cần chờ nước rút.

## Độ khó

Đo bằng máy đóng vai nhiều kiểu người chơi (`tools/people.ts`). Đêm 1 và 2 gần như không thua được, đêm 3 là trùm đầu, đêm 5 là bài thi.

- Người chơi trung bình thắng một mạch, tới đêm 5 trống còn khoảng tám phần.
- Người mới thường thua đêm 5 một lần, đôi khi thua đêm 4.
- Thua đêm nào thì chơi lại từ sáng hôm đó, và cả làng góp thêm tre, đá, đồng, tối đa ba lần. Như vậy bức tường thấp dần mà người chơi giỏi không bị game nhường.

## Văn hóa nằm trong luật chơi

| Tích xưa | Trong game |
|---|---|
| Sơn Tinh, Thủy Tinh | Đất và nước đua nhau cao. Màn cuối phải gõ trống để núi mọc nhanh hơn nước |
| Trận Bạch Đằng | Bãi cọc chỉ đâm khi nước rút |
| Nỏ thần An Dương Vương | Phép Mưa Nỏ Thần, chòi nỏ cấp ba bắn nỏ liên châu |
| Thánh Gióng | Ngựa sắt lao ra khỏi vòng vây |
| Lạc Long Quân trừ yêu | Ba trùm là Hồ Tinh, Mộc Tinh, Ngư Tinh trong Lĩnh Nam chích quái |
| Trống đồng Đông Sơn | Hòn đảo là mặt trống. Đánh trống để gọi đêm tới |
| Hỏa hổ, súng thần cơ | Cây súng đi theo lịch sử: nỏ, nỏ liên châu, ống phun lửa, súng đồng |
| Cồng chiêng Tây Nguyên | Giàn chiêng làm quái chậm lại |

## Những ranh giới đã giữ

- Kẻ địch là thủy quái và thiên tai, không ám chỉ một nước nào.
- Thần là bên cho phép, không bao giờ là trùm để đánh. Thủy Tinh chỉ bị đẩy lui, không bị giết.
- Không vẽ nhân vật lịch sử có thật. Người chơi là một thủ lĩnh Lạc Việt vô danh.
- Không có súng hiện đại.

## Đòn đánh

Mỗi mũi tên, luồng lửa hay viên đạn của chính thủ lĩnh đều hiện số máu, làm quái giật lùi, bẹp xuống rồi bật lại, và có tiếng trúng riêng. Hạ được quái thì cả thế giới khựng lại vài phần trăm giây. Chòi bắn thì nhẹ hơn, để người chơi luôn biết đâu là đòn của mình. Con nào đã trúng đòn thì có thanh máu trên đầu.

## Độ mượt

Màn hình bao nhiêu hertz thì game vẽ bấy nhiêu hình một giây. Bốn luật giữ cho được điều đó:

1. Không dựng gì trong lúc chơi. Mô hình, shader, hình trên thẻ và cả cách trình duyệt vẽ giao diện đều xong sau màn chờ, và màn chờ chỉ mở khi card đồ họa báo đã vẽ xong thật; game tự diễn thử vài khung ngày, hoàng hôn, đêm ở đó.
2. Không tính thứ không ai thấy. Shader có bản ngày, bản đêm và bản cho lúc giao nhau; vật ngoài khung hình bị bỏ, trừ khi bóng của nó còn lọt vào; mỗi điểm ảnh chỉ hỏi những ngọn đèn chiếu tới nó.
3. Âm thanh được tạo ở luồng riêng.
4. Máy không theo kịp thì thế giới vẽ thưa hơn một chút rồi làm nét lại, chữ và giao diện luôn giữ nguyên độ nét. Dư sức thì tự nét trở lại (`src/game/pace.ts`).

## Hình ảnh

Thế giới là một mô hình thu nhỏ có thật: đất, cỏ, gỗ, rơm, gốm, đồng, vải, da, vảy, mỗi thứ bắt sáng theo cách riêng. Ngày và đêm là cùng một chất liệu dưới hai thứ ánh sáng: nắng xiên, và trăng cùng đèn lửa. Lúc đánh trống, một vành lửa cháy từ mặt trống ra tới chân trời và kéo đêm theo sau nó. (Bản đầu là tranh Đông Hồ và sơn mài; còn trong git tới 24/12/2026.)

| Kỹ thuật | Nằm ở đâu |
|---|---|
| Nhiễu tự sinh, để đất không phẳng lì | `skins.ts`, nhánh TERRAIN trong `uber.ts` |
| Bản đồ pháp tuyến, từng vết nứt | `skins.ts`: mười ba tấm da vật liệu, máy tự vẽ lúc tải trang |
| Độ nhám: chỗ bóng chỗ bụi, ướt ở mép nước và khi mưa | `palette.ts` cho từng chất, `uber.ts` cho bụi, nước, gỉ đồng |
| Bóng ở góc khuất | `AIR` trong `composite.glsl.ts`, nửa độ nét |
| Bóng đổ mềm, càng xa vật càng nhòe | `shadow` trong `uber.ts` |
| Nắng xuyên qua cờ, lá, cánh hoa | `thin` trong `palette.ts` và `uber.ts` |
| Mặt nước soi bóng | `reflect` trong `stage.ts` |
| Lưới sáng dưới đáy nước | nhánh nước trong `COMPOSITE` |
| Viền sáng ở mọi mép | `rim` trong `uber.ts`; quái viền lạnh, thủ lĩnh viền ấm |
| Sương có khối, quầng đèn trong hơi ẩm | `AIR` |
| Lửa tự sáng và tỏa quầng | `fire` trong `palette.ts`, `BLOOM_*`, `src/fx/sprites.ts` |
| Đường cong màu của phim nhựa | `MERGE` |

Mọi thứ tới trước `MERGE` là lượng ánh sáng, không có trần; chỉ ở đó nó mới thành màu. Điện thoại dùng bản nhẹ (`LITE`): ít mẫu hơn, cùng một ánh sáng.

Bên mình màu ấm, bên địch màu lạnh, mắt đỏ. Chỉ thủ lĩnh có nét viền, mảnh và mềm, để không bao giờ lạc trong đám đông.

Mọi hình khối, hoa văn và tiếng động đều do code vẽ và tổng hợp ra. Nhạc và giọng đọc làm bằng ElevenLabs, bản gốc nằm trong `audio-src/`. Gói Creator cho dùng trong game nhỏ; nếu sau này game bán được nhiều thì xem lại điều khoản nhạc của họ.

Nhạc đi chậm và thưa, theo hướng nhã nhạc và nhạc lễ: đàn bầu, đàn tranh, sáo, chuông, cồng chiêng. Không trống điện tử, không bass. `tools/loop.py` giữ dải trầm của mọi bản ở mức thấp.

Ván mới mở đầu bằng một đoạn phim ngắn do chính game diễn (`src/game/film.ts`), máy quay bám theo thủ lĩnh trong lúc đọc Nam quốc sơn hà. Bốn câu Hán Việt đi với cảnh dựng làng, trống gióng ở khoảng nghỉ giữa bài, bốn câu dịch đi với cảnh đánh đêm, tiếng chiêng cuối trùng với cú đánh cuối.

Ba luật của đoạn phim: bắt đầu từ bóng tối với bóng lưng một người; mỗi cảnh có đúng một hình chủ đạo chiếm gần hết khung; cảnh này nhường cảnh kia ngay giữa động tác hoặc tan vào nhau, chỉ cắt gắt khi có một cú đánh. Ngay trước tiếng trống, mọi thứ lặng đi.

Hướng dẫn chỉ là một vùng sáng: cả màn hình tối lại, vùng sáng bay tới đúng chỗ cần bấm rồi co giãn tại đó, kèm một câu ngắn sát bên. Ban đêm trận đánh gần như đứng yên trong lúc hướng dẫn.

Phép Xích Trống Đồng lấy cảm hứng từ Eteru VFX của SunneV. Chỉ lấy ý, không chép code.
