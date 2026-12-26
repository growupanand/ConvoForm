/**
 * Land dots for the demo globe, as run lengths (base 36, sea first) along each
 * line of latitude. Generated from Natural Earth 110m land (public domain).
 */
export const GLOBE_LAT_START = -57.5;
export const GLOBE_STEP = 2.5;
export const GLOBE_ROWS =
  "25|p 1 1l|q 1 1p|r 2 1s|s 3 1u|u 2 1u 1 3|w 2 1q 1 6 1 2|w 4 20 1 1|y 5 1q 3 8 1 1|z 5 1l 1 6 4 a|10 7 o 3 t 4 3 6 9|12 7 n 5 t e 9|13 8 m 7 t d a|14 8 n 7 4 1 o e a|15 a l 8 3 1 p d b|15 b k 9 3 2 q b c|15 d j a 2 2 s 9 d|14 e k b 3 1 t 4 2 2 d|14 g k a 10 2 2 1 e|14 h j b v 1 a 1 c|14 i j a r 2 a 4 4 1 8|13 i j b q 1 c 3 e|14 f l c o 2 2 3 1 1 4 3 g|14 c o d n 2 2 3 p|15 b o e l 1 1 1 3 2 p|15 a h 1 1 1 3 h i 1 1 2 4 2 o|13 9 i p c 1 g 2 l|15 5 j q a 1 a 1 6 1 m|10 2 q n d 2 7 4 6 1 l|y 3 q m 1 3 9 2 7 5 r|u 5 r l 2 5 6 4 4 5 5 1 m|s 3 3 1 3 2 l k 2 6 6 5 2 5 s|r 3 5 2 n k 1 8 3 h o|q 4 u i 1 5 1 1 4 j m|n 1 1 4 u h 1 4 2 o l|m 9 2 1 p k 1 p k|l d n 8 2 1 4 t 3 1 g|j f n 6 4 1 3 r 2 1 1 3 d|i f l 3 4 1 4 7 1 m 1 1 3 1 c|h f k 3 6 1 1 7 1 n g|g g i 4 2 1 1 3 4 2 2 n 2 1 b|g g j 8 2 3 2 o c|g f 2 1 e 12 b|d g i 11 9|d b 1 5 d 1 1 y 3 1 5|b h c 1 2 1 2 r 4 2 4|5 1 4 9 3 3 c 1 3 1 2 o 4 1 4|3 2 3 9 4 1 f 3 2 p 1 1 3|3 d 4 1 3 1 9 2 1 t|2 e 1 2 3 2 3 1 4 2 1 1 1 o|0 1 1 d 1 2 1 3 8 4 1 k|2 3 4 3 1 2 2 4 6 2 6 b 3|7 1 1 1 1 1 3 4 b 7 1 1 4|7 1 1 1 3 3 8 1 2 3 7|8 1 1 4 a 1 6|6 5 e|5 1 1 1 b".split(
    "|",
  );

/** Country centres as "ISO:lat:lng". A dot never shows more than a country. */
const COUNTRY_CENTRES =
  "AW:13:-70 AF:33:65 AO:-12:19 AI:18:-63 AX:60:20 AL:41:20 AD:43:2 AE:24:54 AR:-34:-64 AM:40:45 AS:-14:-170 AQ:-90:0 TF:-49:69 AG:17:-62 AU:-27:133 AT:47:13 AZ:41:48 BI:-3:30 BE:51:4 BJ:10:2 BF:13:-2 BD:24:90 BG:43:25 BH:26:51 BS:24:-76 BA:44:18 BL:19:-63 SH:-16:-6 BY:53:28 BZ:17:-89 BM:32:-65 BO:-17:-65 BQ:12:-68 BR:-10:-55 BB:13:-60 BN:5:115 BT:28:91 BV:-54:3 BW:-22:24 CF:7:21 CA:60:-95 CC:-12:97 CH:47:8 CL:-30:-71 CN:35:105 CI:8:-5 CM:6:12 CD:0:25 CG:-1:15 CK:-21:-160 CO:4:-72 KM:-12:44 CV:16:-24 CR:10:-84 CU:22:-80 CW:12:-69 CX:-10:106 KY:20:-80 CY:35:33 CZ:50:16 DE:51:9 DJ:12:43 DM:15:-61 DK:56:10 DO:19:-71 DZ:28:3 EC:-2:-77 EG:27:30 ER:15:39 EH:25:-13 ES:40:-4 EE:59:26 ET:8:38 FI:64:26 FJ:-18:175 FK:-52:-59 FR:46:2 FO:62:-7 FM:7:158 GA:-1:12 GB:54:-2 GE:42:44 GG:49:-3 GH:8:-2 GI:36:-5 GN:11:-10 GP:16:-62 GM:13:-17 GW:12:-15 GQ:2:10 GR:39:22 GD:12:-62 GL:72:-40 GT:16:-90 GF:4:-53 GU:13:145 GY:5:-59 HK:22:114 HM:-53:73 HN:15:-86 HR:45:16 HT:19:-72 HU:47:20 ID:-5:120 IM:54:-4 IN:20:77 IO:-6:72 IE:53:-8 IR:32:53 IQ:33:44 IS:65:-18 IL:31:35 IT:43:13 JM:18:-77 JE:49:-2 JO:31:36 JP:36:138 KZ:48:68 KE:1:38 KG:41:75 KH:13:105 KI:1:173 KN:17:-63 KR:37:128 XK:43:21 KW:30:46 LA:18:105 LB:34:36 LR:7:-9 LY:25:17 LC:14:-61 LI:47:10 LK:7:81 LS:-29:29 LT:56:24 LU:50:6 LV:57:25 MO:22:114 MF:18:-64 MA:32:-5 MC:44:7 MD:47:29 MG:-20:47 MV:3:73 MX:23:-102 MH:9:168 MK:42:22 ML:17:-4 MT:36:15 MM:22:98 ME:43:19 MN:46:105 MP:15:146 MZ:-18:35 MR:20:-12 MS:17:-62 MQ:15:-61 MU:-20:58 MW:-13:34 MY:3:113 YT:-13:45 NA:-22:17 NC:-21:166 NE:16:8 NF:-29:168 NG:10:8 NI:13:-85 NU:-19:-170 NL:53:6 NO:62:10 NP:28:84 NR:-1:167 NZ:-41:174 OM:21:57 PK:30:70 PA:9:-80 PN:-25:-130 PE:-10:-76 PH:13:122 PW:8:135 PG:-6:147 PL:52:20 PR:18:-66 KP:40:127 PT:40:-8 PY:-23:-58 PS:32:35 PF:-15:-140 QA:26:51 RE:-21:56 RO:46:25 RU:60:100 RW:-2:30 SA:25:45 SD:15:30 SN:14:-14 SG:1:104 GS:-54:-37 SJ:78:20 SB:-8:159 SL:9:-11 SV:14:-89 SM:44:12 SO:10:49 PM:47:-56 RS:44:21 SS:7:30 ST:1:7 SR:4:-56 SK:49:20 SI:46:15 SE:62:15 SZ:-26:32 SX:18:-63 SC:-5:56 SY:35:38 TC:22:-72 TD:15:19 TG:8:1 TH:15:100 TJ:39:71 TK:-9:-172 TM:40:60 TL:-9:126 TO:-20:-175 TT:11:-61 TN:34:9 TR:39:35 TV:-8:178 TW:24:121 TZ:-6:35 UG:1:32 UA:49:32 UM:19:167 UY:-33:-56 US:38:-97 UZ:41:64 VA:42:12 VC:13:-61 VE:8:-66 VG:18:-65 VI:18:-65 VN:16:108 VU:-16:167 WF:-13:-176 WS:-14:-172 YE:15:48 ZA:-29:24 ZM:-15:30 ZW:-20:30";

const centres = new Map(
  COUNTRY_CENTRES.split(" ").map((entry) => {
    const [code = "", lat, lng] = entry.split(":");
    return [code, { lat: Number(lat), lng: Number(lng) }] as const;
  }),
);

export const countryCentre = (code: string | null | undefined) =>
  code ? centres.get(code.toUpperCase()) : undefined;
