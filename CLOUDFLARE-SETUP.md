# پنل اختصاصی معلم بازی‌خانه عربی

این نسخه آزمایشی است و به شاخه اصلی یا سایت عمومی متصل نشده است.

## معماری
- دانش‌آموزان همان GitHub Pages فعلی را می‌بینند؛ به Cloudflare نیاز ندارند.
- پنل معلم روی Cloudflare Worker اجرا می‌شود و با رمز اختصاصی محافظت می‌شود.
- Worker با توکن مخفی GitHub فقط فایل‌های games.json و settings.json را به‌روزرسانی می‌کند.
- با هر تغییر، GitHub Pages فعلی به‌طور خودکار سایت دانش‌آموزان را منتشر می‌کند.
- هیچ توکن یا رمز محرمانه‌ای داخل HTML عمومی قرار نمی‌گیرد.

## Secrets لازم در Cloudflare Worker
- ADMIN_PASSWORD: رمز ورود قوی و اختصاصی معلم
- SESSION_SECRET: رشته تصادفی بلند (حداقل ۳۲ بایت)
- GITHUB_TOKEN: Fine-grained Personal Access Token فقط برای مخزن psh41781-svg/bazi-khane-arabi-hossein-jalili با دسترسی Contents: Read and write

توکن GitHub را هرگز در چت یا فایل‌های عمومی قرار ندهید.

## انتشار
این پروژه با Wrangler و اتصال به یک Git provider قابل انتشار است. برای راه‌اندازی، KV یا دیتابیس جداگانه لازم نیست. ابتدا در Cloudflare یک Worker با همین نام بسازید، فایل worker.js را به‌عنوان کد Worker و پوشه public را به‌عنوان Static Assets متصل کنید، سپس Secrets بالا را در تنظیمات Worker وارد و Deploy کنید.

## نکته مهم
نسخه فعلی هنوز آزمایشی است. تا زمانی که ورود، ثبت، ویرایش، حذف، تغییر مقصد و انتشار Pages آزمایش نشوند، آن را به شاخه main منتقل نکنید.
