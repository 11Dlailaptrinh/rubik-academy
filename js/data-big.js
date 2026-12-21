/* Sinh tự động bởi tools/gen-big.js + tools/build-big.js — công thức 4×4 / 5×5, đã kiểm chứng bằng mô phỏng (js/bigcube.js). */
window.BigData = {
 "4": [
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu Rw",
   "alg": "Rw",
   "desc": "Lớp ngoài cùng + lớp thứ 2 bên phải xoay cùng lúc (2 lớp). Viết thường: <code>r</code>.",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b4s-1"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 2R",
   "alg": "2R",
   "desc": "CHỈ lớp thứ 2 tính từ mặt phải (lớp trong), mặt R không xoay. Còn gọi lớp \"slice\".",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b4s-2"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu Uw'",
   "alg": "Uw'",
   "desc": "2 lớp trên cùng xoay ngược chiều kim đồng hồ. Viết thường: <code>u'</code>.",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b4s-3"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 2F2",
   "alg": "2F2",
   "desc": "Lớp thứ 2 tính từ mặt trước xoay 180°.",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b4s-4"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Wide = ngoài + trong",
   "alg": "Lw' 2L",
   "desc": "Ghép: <code>Lw'</code> (2 lớp trái) rồi <code>2L</code> (lớp 2 bên trái) — 2 lớp này triệt tiêu một phần nhau, chỉ còn mặt L xoay: dùng để hiểu \"wide = ngoài + trong\".",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b4s-5"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 1 ô",
   "alg": "Rw U' Rw'",
   "desc": "Mặt trên còn 1 ô màu xanh lá; mặt trước còn 1 ô màu vàng. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "1 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-6"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 2 ô (trên: thanh, trước: thanh)",
   "alg": "Rw U2 Rw'",
   "desc": "Mặt trên còn 2 ô màu xanh lá xếp thành một thanh; mặt trước còn 2 ô màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "2 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-7"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 2 ô (trên: chéo, trước: chéo)",
   "alg": "Rw' F' Rw2 U' Rw'",
   "desc": "Mặt trên còn 2 ô màu xanh lá xếp thành đường chéo; mặt trước còn 2 ô màu vàng xếp thành đường chéo. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "2 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-8"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 2 ô (trên: thanh, trước: chéo)",
   "alg": "Rw' F' Rw U' Rw U' Rw'",
   "desc": "Mặt trên còn 2 ô màu xanh lá xếp thành một thanh; mặt trước còn 2 ô màu vàng xếp thành đường chéo. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "2 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-9"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 2 ô (trên: chéo, trước: thanh)",
   "alg": "Rw U2 Rw' U Rw U' Rw'",
   "desc": "Mặt trên còn 2 ô màu xanh lá xếp thành đường chéo; mặt trước còn 2 ô màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "2 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-10"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 3 ô",
   "alg": "Rw' F2 Rw2 U' Rw'",
   "desc": "Mặt trên còn 3 ô màu xanh lá; mặt trước còn 3 ô màu vàng. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "3 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-11"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C)",
   "title": "L2C · 4 ô",
   "alg": "Rw' F2 Rw2 U2 Rw'",
   "desc": "Mặt trên còn 4 ô màu xanh lá; mặt trước còn 4 ô màu vàng. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "4 ô"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b4s-12"
  },
  {
   "sec": "edges",
   "group": "Ghép cạnh 3-2-3 (Yau)",
   "title": "Flip-flop — lệch lớp trên",
   "alg": "Uw' R U R' F R' F' R Uw",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa dưới của FL và FR; 2 cánh xanh lá–cam (của FR) cùng ở nửa trên của FL và FR. Cách làm: Uw' lệch lớp trên → R U R' F R' F' R lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, UB, UF, UR — không đụng cạnh tầng dưới, nên giữ nguyên 3 cạnh cross đã làm trong phương pháp Yau → Uw trả lớp: cả FL và FR được ghép, tâm trở lại như cũ.",
   "tags": [
    "3-2-3",
    "FL + FR"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FL",
    "FR"
   ],
   "special": false,
   "id": "b4s-13"
  },
  {
   "sec": "edges",
   "group": "Ghép cạnh 3-2-3 (Yau)",
   "title": "Flip-flop — lệch lớp dưới",
   "alg": "Dw R U R' F R' F' R Dw'",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa trên của FR và FL; 2 cánh xanh lá–cam (của FR) cùng ở nửa dưới của FR và FL. Cách làm: Dw lệch lớp dưới → R U R' F R' F' R lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, UB, UF, UR — không đụng cạnh tầng dưới, nên giữ nguyên 3 cạnh cross đã làm trong phương pháp Yau → Dw' trả lớp: cả FR và FL được ghép, tâm trở lại như cũ.",
   "tags": [
    "3-2-3",
    "FR + FL"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FR",
    "FL"
   ],
   "special": false,
   "id": "b4s-14"
  },
  {
   "sec": "edges",
   "group": "Hai cạnh cuối (L2E)",
   "title": "L2E — lệch lớp trên",
   "alg": "Uw' R F' U R' F Uw",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa dưới của FL và FR; 2 cánh xanh lá–cam (của FR) cùng ở nửa trên của FL và FR. Cách làm: Uw' lệch lớp trên → R F' U R' F lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, DF, UB, DR — có đụng cạnh tầng dưới, nên chỉ dùng khi mọi cạnh khác đã ghép (lúc đó vị trí của chúng chưa quan trọng) → Uw trả lớp: cả FL và FR được ghép, tâm trở lại như cũ.",
   "tags": [
    "L2E",
    "FL + FR"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FL",
    "FR"
   ],
   "special": false,
   "id": "b4s-15"
  },
  {
   "sec": "edges",
   "group": "Hai cạnh cuối (L2E)",
   "title": "L2E — lệch lớp dưới (hay dùng nhất)",
   "alg": "Dw R F' U R' F Dw'",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa trên của FR và FL; 2 cánh xanh lá–cam (của FR) cùng ở nửa dưới của FR và FL. Cách làm: Dw lệch lớp dưới → R F' U R' F lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, DF, UB, DR — có đụng cạnh tầng dưới, nên chỉ dùng khi mọi cạnh khác đã ghép (lúc đó vị trí của chúng chưa quan trọng) → Dw' trả lớp: cả FR và FL được ghép, tâm trở lại như cũ.",
   "tags": [
    "L2E",
    "FR + FL"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FR",
    "FL"
   ],
   "special": false,
   "id": "b4s-16"
  },
  {
   "group": "SPECIAL",
   "special": true,
   "title": "Parity OLL — 1 cạnh bị lật",
   "alg": "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2 Rw' U2 Rw U2 Rw' U2 Rw'",
   "kind": "parity",
   "stage": "oll",
   "start": {
    "flip": "UF"
   },
   "desc": "Khi ghép cạnh xong và giải như 3×3 mà tầng trên có ĐÚNG 1 cạnh bị lật (số cạnh vàng lẻ) — không có trên 3×3. Công thức lật cặp cạnh UF, đồng thời đổi chỗ 2 góc và 2 cạnh bên cạnh, nên sau đó tầng trên đã có chữ thập vàng nhưng các góc cần làm lại: bạn sẽ gặp OLL 23 (xoay U cho đúng thế rồi giải OLL + PLL như bình thường).",
   "tags": [
    "Parity",
    "Chỉ có trên 4×4"
   ],
   "after": "OLL 23",
   "id": "b4s-17"
  },
  {
   "group": "SPECIAL",
   "special": true,
   "title": "Parity OLL — bản rút gọn",
   "alg": "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2",
   "kind": "parity",
   "stage": "oll",
   "start": {
    "flip": "UF"
   },
   "desc": "Công thức khác cho cùng tình huống (đã kiểm chứng cho kết quả giống hệt bản dài). Ngắn hơn khi đã quen các nước r2, l, B2, F2.",
   "tags": [
    "Parity",
    "Chỉ có trên 4×4"
   ],
   "after": "OLL 23",
   "id": "b4s-18"
  },
  {
   "group": "SPECIAL",
   "special": true,
   "title": "Parity PLL — 2 cạnh đối diện đổi chỗ",
   "alg": "2R2 U2 2R2 Uw2 2R2 Uw2",
   "kind": "parity",
   "stage": "pll",
   "desc": "Tầng trên đã vàng nhưng chỉ có 2 cạnh (đối diện) bị đổi chỗ, các góc đúng — PLL 3×3 nào cũng không tạo ra được hình này. Chạy công thức rồi giải PLL như bình thường (nếu cần).",
   "tags": [
    "Parity",
    "Chỉ có trên 4×4"
   ],
   "after": "Góc: đã đúng chỗ · Cạnh: hoán đổi 2 cạnh đối diện",
   "id": "b4s-19"
  }
 ],
 "5": [
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu Rw",
   "alg": "Rw",
   "desc": "2 lớp ngoài bên phải xoay cùng lúc (lớp 1 + lớp 2). Viết thường: <code>r</code>.",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b5s-1"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 3Rw",
   "alg": "3Rw",
   "desc": "3 lớp ngoài bên phải xoay cùng lúc (lớp 1, 2, 3).",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b5s-2"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 2R",
   "alg": "2R",
   "desc": "CHỈ lớp thứ 2 tính từ mặt phải.",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b5s-3"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 3R",
   "alg": "3R",
   "desc": "CHỈ lớp giữa (lớp thứ 3 — cũng chính là lớp giữa của khối 5×5; còn gọi là <code>M</code> khi tính theo mặt trái).",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b5s-4"
  },
  {
   "group": "Ký hiệu lớp rộng & lớp trong",
   "title": "Ký hiệu 2-3R",
   "alg": "2-3R",
   "desc": "Lớp 2 và lớp 3 xoay cùng lúc (không có mặt R ngoài cùng).",
   "tags": [
    "Ký hiệu"
   ],
   "kind": "notation",
   "demo": true,
   "id": "b5s-5"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C) — ghép thanh 1×3",
   "title": "Ghép thanh — đưa thanh từ trước lên trên (U)",
   "alg": "Rw U Rw'",
   "desc": "Thao tác nền tảng của L2C 5×5: cột bên phải của mặt trước (1 thanh 1×3 gồm 2 tâm chéo + 1 tâm chữ thập) lên mặt trên, xoay U, rồi đưa cột về. Mặt trên còn 1 tâm chéo + 1 tâm chữ thập màu xanh lá xếp thành một thanh; mặt trước còn 1 tâm chéo + 1 tâm chữ thập màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Ghép thanh"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-6"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C) — ghép thanh 1×3",
   "title": "Ghép thanh — đưa thanh từ trước lên trên (U')",
   "alg": "Rw U' Rw'",
   "desc": "Thao tác nền tảng của L2C 5×5: cột bên phải của mặt trước (1 thanh 1×3 gồm 2 tâm chéo + 1 tâm chữ thập) lên mặt trên, xoay U, rồi đưa cột về. Mặt trên còn 1 tâm chéo + 1 tâm chữ thập màu xanh lá xếp thành một thanh; mặt trước còn 1 tâm chéo + 1 tâm chữ thập màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Ghép thanh"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-7"
  },
  {
   "sec": "centers",
   "group": "Hai tâm cuối (L2C) — ghép thanh 1×3",
   "title": "Đổi thanh — 2 thanh 1×3 đổi chỗ (U2)",
   "alg": "Rw U2 Rw'",
   "desc": "Thao tác nền tảng của L2C 5×5: cột bên phải của mặt trước (1 thanh 1×3 gồm 2 tâm chéo + 1 tâm chữ thập) lên mặt trên, xoay U, rồi đưa cột về. Mặt trên còn 2 tâm chéo + 1 tâm chữ thập màu xanh lá; mặt trước còn 2 tâm chéo + 1 tâm chữ thập màu vàng. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Ghép thanh"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-8"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chéo",
   "title": "Sửa tâm chéo 1",
   "alg": "Rw U2 Rw' U' Rw U' Rw'",
   "desc": "Chỉ còn tâm chéo lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 1 tâm chéo màu xanh lá; mặt trước còn 1 tâm chéo màu vàng. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chéo"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-9"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chéo",
   "title": "Sửa tâm chéo 2",
   "alg": "Rw U' Rw' U2 Rw U' Rw'",
   "desc": "Chỉ còn tâm chéo lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 2 tâm chéo màu xanh lá xếp thành đường chéo; mặt trước còn 2 tâm chéo màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chéo"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-10"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chéo",
   "title": "Sửa tâm chéo 3",
   "alg": "3Rw U' 3Rw' U2 Rw' F' Rw",
   "desc": "Chỉ còn tâm chéo lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 2 tâm chéo màu xanh lá xếp thành một thanh; mặt trước còn 2 tâm chéo màu vàng xếp thành đường chéo. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chéo"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-11"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chữ thập",
   "title": "Sửa tâm chữ thập 1",
   "alg": "3R U' 3R'",
   "desc": "Chỉ còn tâm chữ thập lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 2 tâm chữ thập màu xanh lá xếp thành một thanh; mặt trước còn 2 tâm chữ thập màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chữ thập"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-12"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chữ thập",
   "title": "Sửa tâm chữ thập 2",
   "alg": "3Rw U 3R' U' Rw'",
   "desc": "Chỉ còn tâm chữ thập lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 2 tâm chữ thập màu xanh lá xếp thành đường chéo; mặt trước còn 2 tâm chữ thập màu vàng xếp thành một thanh. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chữ thập"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-13"
  },
  {
   "sec": "centers",
   "group": "Sửa ô lẻ cuối — tâm chữ thập",
   "title": "Sửa tâm chữ thập 3",
   "alg": "Rw U 3R U' 3Rw'",
   "desc": "Chỉ còn tâm chữ thập lẫn nhau giữa mặt trên và mặt trước, mọi ô khác đã xong. Mặt trên còn 2 tâm chữ thập màu xanh lá xếp thành một thanh; mặt trước còn 2 tâm chữ thập màu vàng xếp thành đường chéo. 4 tâm còn lại đã xong và giữ nguyên.",
   "tags": [
    "L2C",
    "Tâm chữ thập"
   ],
   "kind": "center",
   "hl": "centers",
   "special": false,
   "id": "b5s-14"
  },
  {
   "sec": "edges",
   "group": "Ghép cạnh 3-2-3 (Yau)",
   "title": "Flip-flop — lệch lớp trên",
   "alg": "Uw' R U R' F R' F' R Uw",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa dưới của FL và FR; 2 cánh xanh lá–cam (của FR) cùng ở nửa trên của FL và FR; cạnh giữa ở FR nằm ngược hướng. Cách làm: Uw' lệch lớp trên → R U R' F R' F' R lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, UB, UF, UR — không đụng cạnh tầng dưới, nên giữ nguyên 3 cạnh cross đã làm trong phương pháp Yau → Uw trả lớp: cả FL và FR được ghép, tâm trở lại như cũ.",
   "tags": [
    "3-2-3",
    "FL + FR"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FL",
    "FR"
   ],
   "special": false,
   "id": "b5s-15"
  },
  {
   "sec": "edges",
   "group": "Ghép cạnh 3-2-3 (Yau)",
   "title": "Flip-flop — lệch lớp dưới",
   "alg": "Dw R U R' F R' F' R Dw'",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa trên của FR và FL; 2 cánh xanh lá–cam (của FR) cùng ở nửa dưới của FR và FL; cạnh giữa ở FR nằm ngược hướng. Cách làm: Dw lệch lớp dưới → R U R' F R' F' R lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, UB, UF, UR — không đụng cạnh tầng dưới, nên giữ nguyên 3 cạnh cross đã làm trong phương pháp Yau → Dw' trả lớp: cả FR và FL được ghép, tâm trở lại như cũ.",
   "tags": [
    "3-2-3",
    "FR + FL"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FR",
    "FL"
   ],
   "special": false,
   "id": "b5s-16"
  },
  {
   "sec": "edges",
   "group": "Hai cạnh cuối (L2E)",
   "title": "L2E — lệch lớp trên",
   "alg": "Uw' R F' U R' F Uw",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa dưới của FL và FR; 2 cánh xanh lá–cam (của FR) cùng ở nửa trên của FL và FR; cạnh giữa ở FR nằm ngược hướng. Cách làm: Uw' lệch lớp trên → R F' U R' F lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, DF, UB, DR — có đụng cạnh tầng dưới, nên chỉ dùng khi mọi cạnh khác đã ghép (lúc đó vị trí của chúng chưa quan trọng) → Uw trả lớp: cả FL và FR được ghép, tâm trở lại như cũ.",
   "tags": [
    "L2E",
    "FL + FR"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FL",
    "FR"
   ],
   "special": false,
   "id": "b5s-17"
  },
  {
   "sec": "edges",
   "group": "Hai cạnh cuối (L2E)",
   "title": "L2E — lệch lớp dưới (hay dùng nhất)",
   "alg": "Dw R F' U R' F Dw'",
   "desc": "Tình huống: 2 cánh xanh lá–đỏ (của FL) cùng ở nửa trên của FR và FL; 2 cánh xanh lá–cam (của FR) cùng ở nửa dưới của FR và FL; cạnh giữa ở FR nằm ngược hướng. Cách làm: Dw lệch lớp dưới → R F' U R' F lật cạnh FR tại chỗ (đổi cánh trên ↔ dưới) và đảo các cạnh UL, DF, UB, DR — có đụng cạnh tầng dưới, nên chỉ dùng khi mọi cạnh khác đã ghép (lúc đó vị trí của chúng chưa quan trọng) → Dw' trả lớp: cả FR và FL được ghép, tâm trở lại như cũ.",
   "tags": [
    "L2E",
    "FR + FL"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "FR",
    "FL"
   ],
   "special": false,
   "id": "b5s-18"
  },
  {
   "sec": "edges",
   "special": true,
   "group": "SPECIAL",
   "title": "Parity cạnh 5×5 — 2 cánh lật so với cạnh giữa",
   "alg": "Rw2 B2 U2 Lw U2 Rw' U2 Rw U2 F2 Rw F2 Lw' B2 Rw2",
   "desc": "Gặp ở cạnh cuối cùng khi ghép cạnh 5×5: cạnh giữa đúng nhưng hai cánh hai bên bị lật (ngược màu). Không ghép bằng L2E được — dùng công thức này (chính là công thức parity OLL rút gọn của 4×4, chạy trên 5×5 với Rw = 2 lớp). Tình huống: UF: cánh phải bị lật; cánh trái bị lật.",
   "tags": [
    "Parity cạnh",
    "Chỉ khi ghép cạnh"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "UF"
   ],
   "id": "b5s-19"
  },
  {
   "sec": "edges",
   "special": true,
   "group": "SPECIAL",
   "title": "Parity cạnh 5×5 — tráo cánh giữa 2 cạnh đối diện",
   "alg": "Rw U2 Rw U2 F2 Rw F2 Lw' U2 Lw U2 Rw2",
   "desc": "Hai cạnh UF và UB tráo cánh cho nhau (cánh UF nằm ở UB và ngược lại) mà L2E không xử lý gọn được. Tình huống: UF: nửa trái là cánh vàng–xanh dương (của UB) · UB: nửa trái là cánh vàng–xanh lá (của UF).",
   "tags": [
    "Parity cạnh",
    "Chỉ khi ghép cạnh"
   ],
   "kind": "edge",
   "hl": "edges",
   "hlEdges": [
    "UF",
    "UB"
   ],
   "id": "b5s-20"
  }
 ]
};
