# AFAM · Regjistrimi i biznesit

Formulari hap pas hapi për klientët që duan të regjistrojnë biznes në Kosovë (ARBK), me panelin e AFAM ku vijnë aplikimet dhe gjenerohen dokumentet (Akti i themelimit / Marrëveshja e inkorporimit, Statuti, Autorizimi, Fletëpëlqimi).

- Formulari: `https://afam-regjistrimi.vercel.app/`
- Paneli i AFAM: `https://afam-regjistrimi.vercel.app/#admin`
- Teknologjia: faqe statike + 3 funksione në Vercel (`/api`), të dhënat dhe letërnjoftimet në Supabase (private).

## Vendosja online (rreth 15 minuta)

### 1. Supabase
1. Hyr në supabase.com → **New project** (rajoni: Frankfurt). Ruaje fjalëkalimin e databazës.
2. **SQL Editor → New query**: ngjite krejt `supabase/schema.sql`, ndrysho në rreshtin e fundit `EMAILI-YT@gmail.com` me emailin tënd, pastaj **Run**.
3. **Authentication → Users → Add user → Create new user**: shkruaj të njëjtin email dhe një fjalëkalim. Me këtë hyn në panel.
4. **Authentication → Sign In / Providers**: çaktivizo **Allow new users to sign up** (që askush tjetër të mos krijojë llogari).
5. **Project Settings → API**: kopjo `Project URL` dhe `anon public` (nuk duhet çelës sekret).

### 2. GitHub
1. Krijo repo të ri **privat** (p.sh. `afam-regjistrimi`).
2. Ngarkoji krejt skedarët e këtij folderi (Add file → Upload files, ose me git).

### 3. Vercel
1. **Add New → Project → Import** repo-n nga GitHub. Framework: **Other**. Mos ndrysho asgjë tjetër.
2. Te **Environment Variables** shto (shih `.env.example`):
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_ANON_KEY` = anon public
   - `NOTIFY_EMAIL` = emaili ku do të të vijnë njoftimet
   - `RESEND_API_KEY` = (opsionale) nga resend.com → API Keys, për email të menjëhershëm për çdo aplikim
   - `SITE_URL` = adresa e faqes (p.sh. `https://regjistrimi.afam-ks.com`)
3. **Deploy**.

### 4. Adresa në afam-ks.com (opsionale)
Vercel → Project → **Settings → Domains** → shto `regjistrimi.afam-ks.com`. Vercel të tregon një rresht **CNAME**; shtoje te DNS i domain-it (te hostingu ku e ke afam-ks.com). Pas pak minutash faqja hapet në atë adresë.

### Email-i për aplikime të reja
Me `RESEND_API_KEY` dhe `NOTIFY_EMAIL`, për çdo aplikim të vjen email menjëherë (biznesi, pronarët, telefoni dhe linku i panelit). Me dërguesin e paracaktuar `onboarding@resend.dev`, Resend dërgon vetëm te emaili me të cilin e ke hapur llogarinë në Resend, prandaj përdore të njëjtin email te `NOTIFY_EMAIL`. Nëse do dërgues `@afam-ks.com`, verifikoje domain-in te Resend dhe vendose `RESEND_FROM`.

## Siguria
- Faqja përdor vetëm çelësin publik (anon); nuk ka çelës sekret në Vercel. Klientët mund vetëm të ngarkojnë letërnjoftime (pa i lexuar) dhe të dërgojnë aplikimin përmes funksionit `submit_application` në databazë.
- Letërnjoftimet ruhen në bucket privat `ids` dhe hapen vetëm nga paneli, me linqe që skadojnë pas 10 minutash.
- Vetëm emailet në tabelën `admins` i shohin aplikimet. Për të shtuar një koleg: `insert into admins(email) values ('kolegu@afam-ks.com');` dhe krijo user për të.

## Ndryshimi i shablloneve
Dokumentet plotësohen nga shabllonet e AFAM në `public/tpl/*.json`. Nëse e ndryshon ndonjë shabllon në Word, dërgoje dhe e përditësoj lidhjen e fushave.

## Instalimi në desktop
Hape faqen në Chrome ose Edge dhe kliko **Instalo në desktop** (ose ikonën e instalimit te shiriti i adresës). Paneli hapet si aplikacion me `/#admin`.

## Në serverin tuaj (pa Vercel)
Kërkon Node.js 18+ (pa `npm install`, nuk ka varësi):
```
SUPABASE_URL=... SUPABASE_ANON_KEY=... NOTIFY_EMAIL=... SITE_URL=https://regjistrimi.afam-ks.com PORT=3000 node server.js
```
Vendoseni pas nginx/Apache me HTTPS (proxy te `127.0.0.1:3000`) dhe mbajeni gjallë me systemd ose pm2.
