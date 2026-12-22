# جدول حلقات تحفيظ القرآن الكريم — Ahmed Elsheikh

## المميزات
- واجهة عربية RTL ومتوافقة مع الهاتف.
- اختيار اليوم يعرض الحلقات المسجلة في هذا اليوم فقط.
- جدول أسبوعي يعرض كل الأيام ومواعيد الحلقات.
- إضافة أكثر من حلقة للمجموعة نفسها في أيام مختلفة.
- منع تكرار اليوم والساعة حتى لو اختلف اسم المجموعة.
- إدارة محمية بكلمة مرور: الإضافة والتعديل والحذف للمسؤول فقط.
- قراءة الجدول متاحة للزوار دون تسجيل دخول.
- تخزين المواعيد في ملف JSON داخل مستودع GitHub عبر API؛ لا يعتمد على ملفات Vercel المؤقتة.

## النشر على Vercel
ارفع محتويات هذا المجلد إلى مستودع `ayman318/mawaeid-site` مع استبدال `public/index.html` و`api/appointments.js` وباقي ملفات المشروع، ثم انتظر اكتمال Deploy.

## Environment Variables
يجب ضبط القيم التالية على Production (وكذلك Preview إن رغبت في اختبار Preview):

| Key | Value |
|---|---|
| GITHUB_TOKEN | GitHub token بصلاحية Contents: Read and write للمستودع المحدد |
| GITHUB_OWNER | ayman318 |
| GITHUB_REPO | mawaeid-site |
| GITHUB_BRANCH | main |
| DATA_FILE_PATH | data/appointments.json |
| ADMIN_PASSWORD | اختر كلمة مرور قوية خاصة بإدارة الشيخ |

`GITHUB_TOKEN` و`ADMIN_PASSWORD` من النوع Secret. باقي القيم Configuration. بعد تعديل أي متغير بيئة، نفّذ Redeploy.

## تنبيه
لا تضع GitHub token في ملفات الواجهة أو تشاركه. غيّر كلمة مرور الإدارة إذا وصلت لشخص آخر. بيانات الجدول العامة للقراءة، أما عمليات التعديل فتحتاج كلمة مرور الإدارة.
