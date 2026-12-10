# Supabase өгөгдлийн сангийн тохиргоо

SQL migration-уудыг [`school_portal_setup.sql`](./school_portal_setup.sql) файлд анхны хамаарлын дарааллаар нэгтгэсэн. Үүнд хуучин Auth metadata-аас өгөгдөл шилжүүлэх алхмууд орсон.

Шинэ Supabase төсөлд уг файлыг нэг удаа бүхэлд нь ажиллуулахад одоогийн schema, realtime cache invalidation болон атомик хадгалалтын RPC-үүд үүснэ. `fill_test_external_credentials.sql` нь зөвхөн туршилтын өгөгдөл тул setup-д зориуд оруулаагүй.

## Суралцахуйн зорилт ба олон төлөвлөгөө

Одоо ажиллаж байгаа төсөлд энэ боломжийг deploy хийхээс өмнө Supabase-ийн **SQL Editor** дээр [`20261203_curriculum_alignment.sql`](./20261203_curriculum_alignment.sql)-ийг ажиллуулна. Энэ нь багшийн одоогийн төлөвлөгөөний өгөгдлийг хадгалж, нэг багш олон төлөвлөгөө оруулах хүснэгтийг шинэчлэн, анги-хичээлийн суралцахуйн зорилтын хүснэгтийг үүсгэнэ. Шинэ төсөлд эдгээр алхам `school_portal_setup.sql` файлд бий.

Түлхүүр үгийн давхцалд суурилсан хуучин шалгалт одоогоор унтраалттай; дараа хэрэгтэй бол backend-ийн `CURRICULUM_ALIGNMENT_ENABLED=true` тохиргоогоор буцаан асааж болно. Үүний оронд `render.yaml` дээр төлөвлөгөөг Gemini AI-аар хянуулах `CURRICULUM_AI_ENABLED=true` тохиргоог асаасан. Шалгалт төлөвлөгөө илгээгдсэний дараа background task хэлбэрээр ажиллаж, менежерийн тохируулсан API key-г ашиглана. Шинжилгээ хийхэд анги, хичээлийн суралцахуйн зорилт бүртгэгдсэн, менежерийн API key болон `GEMINI_KEYS_ENCRYPTION_KEY` тохируулагдсан байх шаардлагатай. AI дүгнэлт нь зөвлөмж бөгөөд эцсийн шийдвэрийг менежер гаргана.

## Менежер тус бүрийн Gemini үнэлгээ

Одоо байгаа төсөлд [`20261203_curriculum_alignment.sql`](./20261203_curriculum_alignment.sql), дараа нь [`20261203_manager_gemini_review.sql`](./20261203_manager_gemini_review.sql), эцэст нь [`20261203_gemini_single_manager_backfill.sql`](./20261203_gemini_single_manager_backfill.sql)-ийг тухайн Supabase төсөл дээр ажиллуулна. Сүүлчийн migration нь яг нэг MOES менежер байвал одоогийн багш, хяналтын өгөгдлийг түүнд автоматаар холбоно. Олон эсвэл нэг ч менежер байвал дур мэдэн сонголгүй холбоосыг хэвээр үлдээнэ. Шинэ төсөлд эдгээр бүтэц `school_portal_setup.sql`-д бий; менежерийг гараар оноох UI шаардлагагүй.

Одоогоор ганц менежер ашиглана. Дараа нь `assigned_manager_id` холбоосыг ашиглан бага/дунд/ахлах анги эсвэл БУЗАН/НУЗАН зэрэг нэгжээр хариуцлага хуваарилах боломжтой; яг аль дүрмийг ашиглахыг тусад нь шийднэ. Цаашдын дүрэмд БАЗАН-д тусдаа менежер хариуцах хувилбарыг мөн харгалзана. Менежер өөрийн Gemini API key-г системийн самбарт оруулна.

Fernet түлхүүрийг тусад нь локал орчинд үүсгэнэ:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Үүссэн түлхүүрийг Render backend үйлчилгээний **Environment** хэсэгт нууц тохиргоо болгон `GEMINI_KEYS_ENCRYPTION_KEY` нэрээр хадгална. `render.yaml`-д AI тохиргоо асаалттай; хуучин түлхүүр үгийн шалгалт `CURRICULUM_ALIGNMENT_ENABLED=false` хэвээр байна. Загварын нэрийг өөрчлөх шаардлагатай бол `CURRICULUM_AI_MODEL` тохируулна (анхдагч нь `gemini-3.5-flash-lite`). Gemini API key-г Fernet түлхүүр болгон ашиглаж болохгүй. Менежерийн API key өгөгдлийн санд шифрлэгдэн хадгалагдах бөгөөд API-гаар буцааж харуулахгүй.

Менежер түлхүүрээ хадгалахаасаа өмнө Gemini-ийн үнэгүй API үйлчилгээний өгөгдөл ашиглах нөхцөлийг зөвшөөрнө. Backend текстээс и-мэйл, утасны дугаар, регистрийн дугаар, холбоосыг халхлах боловч хүний нэр, сургууль болон бусад бүх таних мэдээллийг алдаагүй илрүүлж чадахгүй. Хувийн болон нууц мэдээлэл агуулсан файлыг үнэгүй API руу илгээж болохгүй. AI-ийн хариу нь урьдчилсан санал бөгөөд менежер заавал хянаж эцсийн шийдвэр гаргана. Gemini алдаа гарсан ч багшийн төлөвлөгөө хадгалагдана.

## Групп чат

Шинэ төсөлд групп чатны хүснэгт, хязгаарлалтууд `school_portal_setup.sql`-д багтсан. Өмнө нь тохируулсан төсөлд групп чат идэвхжүүлэхийн өмнө SQL Editor дээр [`20261207_school_chat_groups.sql`](./20261207_school_chat_groups.sql)-ийг ажиллуулна. `school_portal_setup.sql`-ийг бүхэлд нь дахин ажиллуулах шаардлагагүй.

## Realtime кэш ба зэрэгцээ хуваарь импортлох

Шинэ төсөлд [`20261208_dashboard_cache_version.sql`](./20261208_dashboard_cache_version.sql), [`20261209_atomic_schedule_import.sql`](./20261209_atomic_schedule_import.sql), [`20261210_atomic_teacher_class_replace.sql`](./20261210_atomic_teacher_class_replace.sql)-ийн өөрчлөлтүүд `school_portal_setup.sql`-д багтсан. Одоо байгаа төсөлд эхний migration нь бүх хэрэглэгчийн самбарын кэшийг өгөгдөл өөрчлөгдөхөд шинэчилж, дараагийнх нь өөр өөр улирлын хуваарийг зэрэг импортлоход хамгаалж, сүүлийнх нь даасан анги болон хуваарийн мөрүүдийг зэрэг солиход зөрчилдөхөөс сэргийлнэ. Эдгээр migration өмнө нь ажиллаагүй бол backend хувилбарыг deploy хийхээс өмнө SQL Editor дээр тус тусад нь ажиллуулна.

## Одоо ажиллаж байгаа Supabase төсөл

Өмнөх migration-ууд ажилласан төсөлд `school_portal_setup.sql` файлыг бүхэлд нь дахин ажиллуулж болохгүй. Хуучин өгөгдөл шилжүүлэх зарим хэсэг хуучин Auth metadata-г устгаж болзошгүй.

`teacher_profiles` хүснэгтэд `esis_id`, `esis_pass`, `medle_id`, `medle_pass` баганууд аль хэдийн байгаа одоогийн төсөлд:

1. Supabase Dashboard-д Render backend-ийн `SUPABASE_URL`-тай ижил төслийг сонгоно.
2. **SQL Editor** → **New query** хэсгийг нээнэ.
3. `school_portal_setup.sql` файлаас `-- Source: 20261201_external_login_credential_encryption.sql` мөрөөр эхэлсэн хэсгийг олоод файлын төгсгөл хүртэлх хэсгийг ажиллуулна. Энэ хэсэг хуучин `shared_login_pass` багана болон `moes_id`/`moes_pass`-ийг нэмнэ, хоосон `esis_id`-д хуучин `lms_username`-ийг шилжүүлж, дараа нь хуучирсан `lms_username` багана болон Auth metadata-г устгана. Gmail, Mozaik-д одоо MOES нэвтрэх мэдээлэл ашиглана; `shared_login_pass` ашиглахгүй.
4. Долоон багана үүссэнийг дараах query-гаар шалгана:

   ```sql
   select column_name, data_type
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'teacher_profiles'
     and column_name in ('esis_id', 'esis_pass', 'medle_id', 'medle_pass', 'shared_login_pass', 'moes_id', 'moes_pass')
   order by column_name;
   ```

   Үр дүнд долоон багана бүгд гарсан байх ёстой. Эхний дөрвөн баганын аль нэг байхгүй бол `school_portal_setup.sql` файлаас `-- Source: 20261201_external_login_credentials.sql` мөрөөр эхэлсэн гадаад нэвтрэх мэдээллийн хоёр хэсгийг ажиллуулна.

## Шинэ Supabase төсөл

Энэ заавар цоо шинэ Supabase төсөлд зориулагдсан. **SQL Editor** → **New query** хэсэгт `school_portal_setup.sql` файлыг бүхэлд нь нэг удаа ажиллуулна. Файл хүснэгтүүд, realtime кэшийн тохиргоо, зөвхөн service-role-д нээлттэй RPC-үүдийг үүсгэж, байвал дэмжигдсэн хуучин Auth metadata-г шинэ хүснэгтүүд рүү шилжүүлнэ. Backend хувилбарыг deploy хийхээс өмнө SQL тохиргоо амжилттай дууссан байх ёстой. Ажиллаж байгаа төсөлд энэ файлыг дахин ажиллуулахгүй; зөвхөн хараахан хэрэглээгүй versioned migration-уудаа ажиллуулна.

## Нэвтрэх мэдээлэл шифрлэх түлхүүр ба deploy

Багшийн гадаад нэвтрэх нууц үг үүсгэх эсвэл импортлохоос өмнө Render backend-д зөвхөн backend-д ашиглах нууц тохиргоо болгон `EXTERNAL_CREDENTIALS_ENCRYPTION_KEY`-г үүсгэнэ. Fernet түлхүүр үүсгэх жишээ:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Үүссэн утгыг Render backend үйлчилгээний **Environment** хэсэгт `EXTERNAL_CREDENTIALS_ENCRYPTION_KEY` нэрээр оруулаад үйлчилгээг хадгалж, дахин асаана/deploy хийнэ. Энэ түлхүүр нь Supabase-ийн `SUPABASE_SERVICE_ROLE_KEY` биш. Аль ч түлхүүрийг SQL, Vercel эсвэл эх кодод хадгалж болохгүй. Fernet түлхүүрийг тогтвортой хадгална: хадгалсан нууц үгийг дахин шифрлэхгүйгээр түлхүүрийг солих эсвэл алдах нь ciphertext-ийг тайлах боломжгүй болгоно.

Өмнө browser extension-д хадгалсан эсвэл өгөгдлийн санд шууд оруулсан гадаад нууц үг автоматаар шилжихгүй, шифрлэгдэхгүй. Багш үүсгэх/импортлох формоор дахин оруулна. Гадаад нууц үгийг зөвхөн нэвтэрсэн тухайн багшид харуулна; админы багшийн жагсаалт болон Excel экспортод оруулахгүй.

Багшид урилга илгээхийн тулд Supabase Auth-ийн **Site URL** болон зөвшөөрөгдсөн redirect URL-уудыг portal руу буцахаар тохируулна. API үүсгэсэн нууц үгийг буцаадаггүй.

Ирцийг Улаанбаатарын UTC+8 бүсийн өдөр бүрийн 07:00 цагт автоматаар шинэчилнэ. Render-ийн Free үйлчилгээ унтсан үед ажиллуулахын тулд GitHub Actions нь UTC-ийн 23:00 цагт хамгаалалттай backend endpoint дуудна. Үүнийг ажиллуулахын тулд Render backend-ийн Environment хэсэг болон GitHub repository-ийн **Settings → Secrets and variables → Actions** хэсэгт ижил, санамсаргүй `ATTENDANCE_CRON_SECRET` утгыг тохируулна. GitHub Actions-ийн schedule заримдаа ачааллаас шалтгаалан хоцорч болох ба тухайн endpoint нь ажлын өдрүүдэд өнөөдрийн ирцийг нөхөж бүртгэнэ; амралтын болон нийтээр амрах өдрийг алгасана.
