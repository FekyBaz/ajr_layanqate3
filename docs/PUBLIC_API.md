# Public Sharing API — أجر لا ينقطع

واجهة برمجة تطبيقات عامة للقراءة فقط (**Public Read-Only API**) تتيح للمنصات الخارجية، وتطبيقات الجوال، وإضافات المتصفح (مثل إضافة **تثبّت**) جلب الأذكار والأدعية والآيات والأحاديث والفوائد **المعتمدة والموافق عليها فقط**.

---

## نقطة النهاية الأساسية (Base Endpoint)

```text
GET https://ajr-layanqate3.vercel.app/api/public/submissions
```

- **المصادقة:** لا تتطلب مفتاح API (مفتوحة للقراءة العامة).
- **CORS:** مفعّل لجميع النطاقات وإضافات المتصفح (`Access-Control-Allow-Origin: *`).
- **التخزين المؤقت (Caching):** مدعوم عبر Vercel Edge CDN لحماية الأداء وتقليل زمن الاستجابة.

---

## المعاملات المتاحة (Query Parameters)

| المعامل | القيم المسموحة | الافتراضي | الوصف |
| :--- | :--- | :--- | :--- |
| `type` | `all`, `dhikr`, `dua`, `ayah`, `hadith`, `benefit` | `all` | فلترة المحتوى حسب النوع |
| `sort` | `latest`, `most_shared`, `random` | `latest` | طريقة الترتيب أو الجلب العشوائي |
| `daily` | `1`, `true` | `false` | إرجاع الذكر/الدعاء المختار لليوم فقط |
| `page` | رقم صحيح ≥ 1 | `1` | رقم الصفحة (في غير وضع `random` و`daily`) |
| `limit` | رقم صحيح بين 1 و 50 | `10` | عدد العناصر المطلوبة في الاستجابة |

---

## أمثلة الاستخدام (Usage Examples)

### 1. جلب مشاركة عشوائية (مناسب لإضافات المتصفح والودجات)
```bash
curl "https://ajr-layanqate3.vercel.app/api/public/submissions?sort=random&limit=1"
```

### 2. جلب ذكر اليوم (Daily Feature)
```bash
curl "https://ajr-layanqate3.vercel.app/api/public/submissions?daily=1"
```

### 3. جلب أحدث 10 أدعية معتمدة
```bash
curl "https://ajr-layanqate3.vercel.app/api/public/submissions?type=dua&sort=latest&limit=10&page=1"
```

### 4. مثال JavaScript (في إضافة متصفح مثل "تثبّت" أو موقع خارجي)
```javascript
async function fetchApprovedDhikr({ type = 'all', sort = 'random', limit = 1 } = {}) {
  const url = new URL('https://ajr-layanqate3.vercel.app/api/public/submissions');
  url.searchParams.set('type', type);
  url.searchParams.set('sort', sort);
  url.searchParams.set('limit', String(limit));

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  return data.items || [];
}
```

---

## شكل الاستجابة (Response Format)

```json
{
  "success": true,
  "timestamp": "2026-12-01T03:45:00.000Z",
  "source": "أجر لا ينقطع",
  "siteUrl": "https://ajr-layanqate3.vercel.app",
  "mode": "random",
  "items": [
    {
      "id": "uuid",
      "text": "اللهم اغفر لي ولوالدي وللمؤمنين والمؤمنات",
      "type": "dua",
      "typeLabel": "دعاء",
      "author": "أحمد",
      "shareCount": 12,
      "createdAt": "2026-11-21T10:00:00.000Z",
      "url": "https://ajr-layanqate3.vercel.app/community.html?type=dua"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 1,
    "total": 42,
    "totalPages": 42
  }
}
```

> **ملاحظة:** الحقل `text` يُرجع دائماً النص المعتمد والنهائي (يُقدَّم `corrected_message` إن وُجد بعد المراجعة على `message`).

---

## حدود الاستخدام والاستهلاك العادل (Rate Limits & Fair Use)

- **نقطة القراءة (`GET /api/public/submissions`):**
  - مفتوحة بدون API Key وتعتمد على التخزين المؤقت في **Vercel Edge CDN**:
    - القوائم العادية (`latest`, `most_shared`): تخزين مؤقت على CDN لمدة 5 دقائق (`s-maxage=300`).
    - المشاركة اليومية (`daily=1`): تخزين مؤقت لمدة 30 دقيقة (`s-maxage=1800`).
    - الوضع العشوائي (`sort=random`): تخزين قصير لمدة 10 ثوانٍ (`s-maxage=10`).
  - **إرشادات الاستهلاك العادل:** يُنصح بتخزين النتائج محلياً في الإضافة أو التطبيق (Local Cache) وتجنب إرسال طلبات متكررة في كل ثانية أو عند كل نقرة، واستخدام `limit` مناسب (الحد الأقصى `50`).
- **نقطة عدّاد الظهور المجمّع (`POST /api/public/views`):**
  - محمية بحد أقصى **48 طلباً كل 24 ساعة** لكل عنوان IP، وبحد أقصى **50 معرفاً** و**100 ظهور إجمالي** في الدفعة الواحدة.

---

## حقوق إعادة التوزيع ومصادر المحتوى

- تقتصر البيانات المتاحة عبر هذا المسار على المشاركات المعتمدة فقط (`Approved` / `Posted`)، مع استبعاد تام للبيانات الشخصية والصدقات الجارية الخاصة والمسودات المعلقة أو المرفوضة.
- تخضع ضوابط المصادر الشرعية، والتمييز بين النص الأصلي والمصحح، وشروط إعادة النشر وعدم التحريف للوثيقة المرجعية:  
  👉 [توثيق مصادر المحتوى الشرعي وسير عمل المراجعة](./CONTENT_PROVENANCE_AND_REVIEW.md).
