# Prompt Gemini cho ảnh 12 loài mới (2026-12-02)

Các loài thêm 2026-12-02 (cá hiếm, rất hiếm, huyền thoại) chưa có ảnh. Trong lúc chờ, Sổ tay và thẻ "Câu được!" vẽ
hình SVG theo tham số (`src/ui/art/fish.ts`). Mỗi loài một prompt bên dưới, cùng khung như ảnh cũ: nhìn ngang, đầu
bên trái, đuôi bên phải, thân thẳng, nền sáng trơn, không có tay người, ảnh như chụp thật, màu và vây đúng để nhận ra
loài.

Sau khi có ảnh: tách nền (`scripts/fish-cutout.swift`), bóc viền trắng (`scripts/fish-dehalo.py`), đóng khung 2:1
640×320 WebP (`scripts/fish-webp.py`), lưu `public/fish/<id>.webp`, thêm vào `FISH_PHOTOS` (`src/ui/art/photos.ts`),
thêm một dòng vào `ASSETS.md` (ghi rõ ảnh do AI tạo), bỏ id khỏi `PENDING_PHOTOS` trong `src/ui/art/photos.test.ts`.
Cá thân cao chạm lề trên dưới thì đo lại mõm và đuôi cho `FISH_SPAN`.

**Trắm đen khủng** không cần ảnh riêng: dùng chung ảnh trắm đen (`public/fish/tram_den.webp`).

Phần chung, dán vào cuối mỗi prompt:

> Photorealistic studio photograph of a single whole fish, exact side view (lateral view), head pointing to the left,
> tail to the right, body straight and horizontal, all fins spread and clearly visible, eye sharp. Plain very light
> grey (#f2f2f2) seamless background, soft even lighting, no shadow under the fish. No hands, no people, no ruler, no
> tray, no water, no text, no watermark. The whole fish fits in a wide 2:1 frame with a small margin. Accurate natural
> colours and scale pattern for species identification.

## loc: Cá lóc (Channa striata), hiếm

> A striped snakehead (Channa striata), adult about 50 cm. Long, almost cylindrical body, flattened snake-like head
> with large scales on top of the head, wide mouth with the lower jaw slightly longer. Very long single dorsal fin
> running from behind the head almost to the tail, long anal fin underneath, rounded tail fin. Colour dark olive-brown
> to blackish on the back, irregular dark chevron-shaped blotches along the flanks, belly pale cream to whitish. No
> barbels.

## tre: Cá trê (Clarias fuscus), hiếm

> A whitespotted clarias catfish (Clarias fuscus), adult about 30 cm. Long eel-like body, flat broad bony head, four
> pairs of long barbels around the mouth. Scaleless smooth skin. Very long dorsal fin and long anal fin, both not
> joined to the rounded tail fin. Colour dark brown-grey on the back with small faint pale spots, lighter greyish belly.
> Short stout spine at the front of each pectoral fin.

## chep_koi: Chép koi (Cyprinus carpio, chép cảnh koi), rất hiếm

> A Kohaku koi carp (ornamental Cyprinus carpio), adult about 55 cm. Typical carp shape: deep, robust body, one long
> dorsal fin, forked tail, two pairs of small barbels at the mouth. Glossy white body with large bright red-orange
> patches on the back and head, fins white, regular large scales visible. Healthy show-quality fish.

## ro_phi_bach_tang: Rô phi trắng bạch tạng (Oreochromis niloticus, dạng bạch tạng), huyền thoại

> An albino Nile tilapia (Oreochromis niloticus, albino form), adult about 30 cm. Tilapia shape: deep, laterally
> compressed body, long spiny dorsal fin, square-ended tail fin. Whole body pinkish-white with a soft pearly sheen, faint
> pink at the fins and gill cover, no dark pigment anywhere, eye red/pink (albino). Faint vertical bars only as very pale
> pink shading.

## chinh_hoa: Cá chình hoa (Anguilla marmorata), hiếm

> A giant mottled eel (Anguilla marmorata), adult about 90 cm, laid straight (not coiled). Long snake-like cylindrical
> body, small pointed head, small eye, dorsal fin and anal fin forming one continuous low fin around the pointed tail.
> Small pectoral fins behind the head. Slimy skin, yellowish-olive to brown with dense dark brown marbled / mottled
> pattern over the back and sides, paler yellowish belly.

## bong: Cá bỗng (Spinibarbus denticulatus), rất hiếm

> A Spinibarbus denticulatus (Vietnamese "cá bỗng"), adult about 45 cm, a large barb from northern Vietnamese rivers.
> Streamlined but solid body, moderately large silvery scales with dark edges, one short high dorsal fin whose last
> hard ray is a strong serrated spine, deeply forked tail, two pairs of barbels at the mouth. Colour olive-bronze to
> greenish grey on the back, silvery gold sides, pale belly, fins greyish with a reddish tinge.

## lang_cham: Cá lăng chấm (Hemibagrus guttatus), rất hiếm

> A spotted longbarbel catfish (Hemibagrus guttatus), adult about 65 cm. Long body, broad flattened head, four pairs
> of barbels, the upper pair very long (reaching past the pectoral fins). Scaleless skin. Short high dorsal fin with a
> spine, long adipose fin on the back before the forked tail. Colour grey to brownish grey with many scattered small
> round dark spots on the back and sides, pale belly.

## anh_vu: Cá anh vũ (Semilabeo obscurus), huyền thoại

> A Semilabeo obscurus (Vietnamese "cá anh vũ"), adult about 40 cm, a rare labeonine carp of the Lô and Đà rivers.
> Elongated, slightly rounded body; blunt rounded snout overhanging an inferior mouth with thick fleshy lips forming a
> sucking disc (show the snout and lips clearly). Dark grey-olive to blackish back, dark grey flanks with large scales,
> lighter grey belly. One moderately long dorsal fin, forked tail, all fins dark grey.

## chien: Cá chiên (Bagarius rutilus), huyền thoại

> A giant devil catfish (Bagarius rutilus / Bagarius sp., Vietnamese "cá chiên"), adult about 120 cm. Large heavy
> catfish with a broad flat head and wide mouth, small eyes on top of the head, four pairs of barbels. Tall dorsal fin
> with a spine, small adipose fin, deeply forked tail with long pointed lobes, large pectoral fins with strong spines.
> Rough, warty skin, yellow-brown to tan with irregular dark brown saddle bands and blotches across the body and fins.

## hoi_van: Cá hồi vân (Oncorhynchus mykiss), hiếm

> A rainbow trout (Oncorhynchus mykiss), farmed adult about 40 cm. Classic trout shape, small adipose fin, slightly
> forked / square tail. Olive-green back, a broad pinkish-red iridescent band along the lateral line from gill cover to
> tail, silvery-white belly, many small black spots over the back, dorsal fin, adipose fin and tail.

## chep_kinh: Chép kính (Cyprinus carpio, dòng chép kính), rất hiếm

> A mirror carp (Cyprinus carpio, mirror strain), adult about 70 cm. Deep, heavy carp body, long dorsal fin, forked
> tail, two pairs of barbels. Skin mostly scaleless and leathery, with only a few large, irregular, shiny mirror scales
> along the dorsal ridge and a line of large scales along the lateral line. Colour bronze-olive on the back, golden
> yellow sides, cream belly, fins reddish brown.

## tam: Cá tầm (Acipenser baerii), huyền thoại

> A Siberian sturgeon (Acipenser baerii), farmed adult about 120 cm. Long body with a pointed, slightly upturned snout,
> inferior mouth with four barbels in front of it (on the underside of the snout). No scales; five rows of bony plates
> (scutes): one along the back, one on each side, one on each side of the belly. Heterocercal tail, the upper lobe
> longer. Dorsal fin set far back near the tail. Colour grey to dark grey-brown on the back, paler grey sides, whitish
> belly, scutes light grey.

# Bốn loài thêm 2026-12-03 (góp ý người chơi: cá săn mồi, cá ăn lửng)

Cùng cách làm như trên: dán phần chung vào cuối mỗi prompt, rồi tách nền, bóc viền, đóng khung. Cá tra và mè vinh
bụng bạc, cá tai tượng thân cao: lúc bóc viền dùng ít lớp (4–6), và đo lại `FISH_SPAN` cho tai tượng nếu chạm lề trên
dưới.

## hong_vy: Cá hồng vỹ mỏ vịt (Phractocephalus hemioliopterus), cá thả hồ dịch vụ

> A redtail catfish (Phractocephalus hemioliopterus), adult about 90 cm. Massive, heavy body, very broad flat head with
> a wide mouth and three pairs of long barbels (one long pair on the upper jaw, two pairs on the chin). Scaleless skin.
> Colour dark grey to black on the head and back, with a sharp boundary to the cream-white lower flanks and belly; a
> broad pale stripe runs along the lower side from the head to the tail. The tail fin and the upper edge of the dorsal
> fin are bright orange-red. Small dark spots on the head and back. High first dorsal fin, small adipose fin.

## tra: Cá tra (Pangasianodon hypophthalmus), cá ăn lửng, ăn mồi rơi

> A striped catfish (Pangasianodon hypophthalmus), farmed adult about 70 cm. Long, laterally compressed shark-like
> body, small head with a wide mouth and two pairs of short barbels, large eyes set low on the head. Scaleless smooth
> skin. Colour dark grey-blue to greyish green on the back, silvery grey sides, white belly; a faint darker stripe along
> the lateral line. High, short dorsal fin set forward, small adipose fin, long anal fin, deeply forked tail fin with
> dark grey edges.

## me_vinh: Cá mè vinh (Barbonymus gonionotus), cá ăn lửng

> A silver barb (Barbonymus gonionotus), adult about 25 cm. Deep, laterally compressed body with a small head and a
> small mouth with two pairs of tiny barbels. Large regular silver scales with a faint golden-olive tint on the back,
> bright silver flanks and belly. High pointed dorsal fin, deeply forked tail fin; dorsal and tail fins greyish, pelvic
> and anal fins with a light orange-yellow tint.

## tai_tuong: Cá tai tượng (Osphronemus goramy), cá ăn lửng

> A giant gourami (Osphronemus goramy), adult about 45 cm. Very deep, oval, laterally compressed body, small head with
> a slightly upturned mouth and thick lips. Long dorsal fin and very long anal fin running back towards the tail,
> rounded tail fin, and very long thread-like pelvic fins trailing under the belly. Colour brownish grey to pinkish
> grey with a soft sheen, scales clearly visible, faint darker vertical bands on the flanks, fins greyish. Adult form
> without the juvenile black spot.
