VINOD KIRYANA STORE - Backend + Admin Panel Starter

फाइलें:
- server.js: Express backend, products/orders API, admin login
- public/admin.html: Admin dashboard
- public/admin.js / admin.css: dashboard code
- render.yaml: Render deployment blueprint
- .env.example: जरूरी environment variables का नमूना

महत्वपूर्ण सुरक्षा:
1. असली पासवर्ड या JWT secret GitHub पर कभी upload न करें।
2. Render Dashboard में Environment Variables सेट करें।
3. ADMIN_PASSWORD कम से कम 12 अक्षर का unique password रखें।
4. JWT_SECRET कम से कम 32 अक्षर का random secret रखें।
5. PostgreSQL database बनाकर उसका Internal/External DATABASE_URL Render service में लगाएँ।
6. यह starter products और orders को PostgreSQL में रखता है; free web service की local files पर निर्भर नहीं है।

Deploy:
1. ZIP extract करें।
2. इसके अंदर की फाइलें GitHub के नए repository में upload करें।
3. Render पर New + Blueprint या Web Service चुनें।
4. PostgreSQL database अलग से बनाएँ और DATABASE_URL जोड़ें।
5. Render Environment में JWT_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD, DATABASE_URL भरें।
6. Deploy के बाद https://YOUR-SERVICE.onrender.com/admin खोलें।

Admin:
- Login URL: /admin
- Username/password वही होंगे जो Render Environment में सेट किए।
- Products: Add/Edit/Delete और stock toggle
- Orders: ग्राहक के ऑर्डर और status अपडेट

सीमाएँ / अगला इंटीग्रेशन:
- यह backend starter है। मौजूदा static storefront के app.js को API से जोड़ना अगला काम है, ताकि products database से आएँ और checkout POST /api/orders पर ऑर्डर सेव करे।
- Product image अभी image URL field से है; image upload/storage integration बाद में जोड़ा जा सकता है।
- Public deploy से पहले test करें और Render की current pricing/storage limits जाँचें।
