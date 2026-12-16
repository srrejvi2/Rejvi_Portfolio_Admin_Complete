# Render Free + Supabase Free setup

এই version-এ Render Persistent Disk দরকার নেই। Website Render Free-তেই চলবে, কিন্তু portfolio data এবং uploaded image/PDF Supabase Storage-এ থাকবে।

## কী persistent থাকবে

- Website content এবং Admin settings
- Admin account hash
- Contact messages
- Articles, comments, reactions
- Content history
- Uploaded PNG/JPG/WebP/PDF
- Admin থেকে Permanent Delete করলে Supabase থেকেও file delete হবে

## 1. Supabase project তৈরি করুন

1. https://supabase.com এ account খুলুন / login করুন।
2. **New project** চাপুন।
3. Project name যেমন `rejvi-portfolio` দিন।
4. Free plan ব্যবহার করুন।
5. Project ready হওয়া পর্যন্ত অপেক্ষা করুন।

## 2. দুইটি value নিন

Supabase Dashboard-এ **Connect** অথবা **Settings > API Keys** থেকে:

- Project URL → `https://xxxxx.supabase.co`
- Server-side **Secret key** → `sb_secret_...`

Secret key কারও সাথে share করবেন না এবং GitHub-এ দেবেন না।

## 3. Render Environment-এ add করুন

Render > আপনার Web Service > **Environment > Edit**

Existing values রাখুন:

```
APP_ORIGIN=https://srrejvi.com
NODE_ENV=production
```

এর সাথে add করুন:

```
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SECRET_KEY=sb_secret_YOUR_KEY
```

Save করুন। `DATA_DIR` লাগবে না।

## 4. Deploy

**আগে থেকেই লাইভ সাইট থাকলে** আগের Supabase project, keys ও bucket-এর নাম অপরিবর্তিত রাখুন। `SUPABASE_INITIALIZE` সেট করবেন না। `npm run setup` পুরোনো অ্যাডমিন বদলে দিতে পারে। লগইনের ত্রুটি সারাতে এটি চালাবেন না। নতুন কোড production-এ প্রথমবার সেভ করার আগে প্রাইভেট বাকেটে মূল ফাইলের যাচাইকৃত কপি রাখে। এটি মিডিয়া ফাইলগুলোর ব্যাকআপ নয়। কেবল একটি সার্ভার ইনস্ট্যান্স চালান।

**শুধু সম্পূর্ণ নতুন প্রজেক্টের জন্য** নিজের কম্পিউটারের নিরাপদ শেলে নতুন প্রজেক্টের Supabase সেটিংস দিয়ে `SUPABASE_INITIALIZE=1` সহ `npm run setup` চালান। আগে দেখে নিন স্থানীয় `DATA_DIR`-এ শুধু সেই ডেটা আছে যা আপনি স্থানান্তর করতে চান। অ্যাডমিন তৈরি হলে ভ্যারিয়েবলটি সরিয়ে নিন। Render-এ এই ভ্যারিয়েবল দেবেন না। ওয়েব সার্ভার চালুর সময় রিমোট ফাইল না পাওয়া গেলে অ্যাপ নিজে থেকে নতুন ডেটা তৈরি করবে না।

GitHub-এ এই project push করার পর Render থেকে **Deploy latest commit** দিন।

শুধু নতুন প্রজেক্টের প্রথমবার স্থানীয় সেটআপ যা করবে

- private `rejvi-state` bucket তৈরি করবে
- public `rejvi-media` bucket তৈরি করবে
- স্থানীয় ফোল্ডারের পুরোনো `data/portfolio.sqlite` থাকলে content/admin/messages/articles migrate করবে
- পুরোনো `data/uploads` files Supabase-এ upload করবে
- website-এর `/uploads/...` references নতুন Supabase URLs-এ convert করবে

নতুন প্রজেক্টে মাইগ্রেশনের পর অ্যাপের স্টার্টআপ সম্পন্ন হয়েছে কি না এবং ডেটা ঠিক আছে কি না যাচাই করুন।

### প্রাইভেট ব্যাকআপ

- প্রোডাকশনে প্রথম পরিবর্তনের আগে নতুন কোড পুরোনো ডেটার সম্পূর্ণ JSON ফাইলটি প্রাইভেট বাকেটের `backups/pre-classic-…` নামে রাখে। আগের রিলিজের কপি অক্ষত থাকে। আপলোডের পর ফাইলটি আবার নামিয়ে SHA-256 মিলিয়ে দেখে। যাচাই ব্যর্থ হলে পাবলিক পেজ পড়া যায়, তবে ডেটা সেভ ও লগইন বন্ধ থাকে।
- এরপর সাত দিন পেরিয়ে প্রথমবার ডেটা সেভ করার সময় অ্যাপ সর্বশেষ সফলভাবে সেভ হওয়া অবস্থার আরেকটি কপি রাখে। নতুন রিলিজের জন্য বরাদ্দ তিনটি স্লটে পালাক্রমে কপি রাখা হয়। প্রতিবার স্লট ব্যবহারের আগে আগের কপির হ্যাশ মেলে কি না পরীক্ষা করা হয়। ব্যাকআপ নেওয়া না গেলে অ্যাপ অন্তত এক ঘণ্টা পর পরবর্তী সেভের সময় আবার চেষ্টা করে।
- ব্যাকআপে লগইনের গোপন তথ্য ও ব্যক্তিগত বার্তা থাকে। প্রাইভেট বাকেটের ফাইল কাউকে দেবেন না। মূল ডেটা ও ব্যাকআপ একই Supabase প্রজেক্টে থাকে। পুরো প্রজেক্ট হারালে পুনরুদ্ধারের জন্য JSON এবং মিডিয়া বাকেটের আলাদা সুরক্ষিত কপি রাখুন। SQLite ব্যবহার করলে সার্ভার বন্ধ করে `DATA_DIR` ফোল্ডারটির সম্পূর্ণ কপি নিন।

### অ্যানালিটিকস

ড্যাশবোর্ডে গত ৩০ দিনের UTC হিসাব থাকে। ভিজিটের পুরোনো রেকর্ড অক্ষত থাকে। নতুন ইউনিক ভিজিটরের সংখ্যা HyperLogLog দিয়ে অনুমান করা হয়। নতুন পরিসংখ্যানে IP, ব্রাউজারের পূর্ণ পরিচয়, ভিজিটরের হ্যাশ বা রেফারারের পূর্ণ লিংক রাখা হয় না। DNT ও Global Privacy Control সংকেত পেলে ইভেন্ট গণনা করা হয় না। Supabase-এ নতুন হিসাব সাধারণত দশ মিনিট পর একসঙ্গে সেভ হয়। হঠাৎ সার্ভার বন্ধ হলে সর্বশেষ অসংরক্ষিত হিসাব বাদ পড়তে পারে। দেশের নাম দেখাতে হলে রিভার্স প্রক্সিকে ব্যবহারকারীর দেওয়া হেডার সরিয়ে নিজে সঠিক কোড বসাতে হবে। এটি নিশ্চিত না হলে `TRUSTED_COUNTRY_HEADER` সেট করবেন না। সে ক্ষেত্রে `Unknown` দেখানো হবে।

## 5. First deploy-এর পর test

- `https://srrejvi.com`
- `https://srrejvi.com/admin`
- Admin login
- একটি test image upload
- Media section-এ দেখুন
- Delete permanently করে page refresh করুন
- Render redeploy করে নিশ্চিত করুন file/data হারায়নি

## 6. Migration confirm হওয়ার পর GitHub clean করুন

Supabase-এ data ঠিকমতো চলে যাওয়ার আগে এই step করবেন না। Confirm হওয়ার পরে local repo থেকে tracked runtime data untrack করতে পারেন:

```powershell
git rm -r --cached data
git add .gitignore
git commit -m "Move persistent data to Supabase"
git push
```

`.gitignore`-এ `data/` থাকার কারণে এরপর runtime database/uploads GitHub-এ যাবে না।

## Local development

Supabase variables না দিলে app আগের মতো local SQLite + `data/uploads` ব্যবহার করবে। তাই localhost development সহজ থাকবে।
