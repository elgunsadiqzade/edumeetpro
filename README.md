# EduMeet Pro

Online təhsil platforması: video dərs, chat, elektron lövhə, 3D model/şəkil izah paneli və müəllim idarəsi.

## Quraşdırma

MongoDB laptopda işlək olsun. `.env` məcburi deyil; default baza:

```txt
mongodb://127.0.0.1:27017/edu_meet_pro
```

Paketləri quraşdır:

```bash
npm run install:all
```

## Laptopda normal işlətmək

```bash
npm run dev
```

Aç:

```txt
http://localhost:5173
```

## Telefon / başqa cihaz kamera testi

Telefonlarda kamera `http://192.168.x.x` üzərindən çox vaxt brauzer tərəfindən bloklanır. Ona görə HTTPS dev rejimini aç:

```bash
npm run dev:https
```

Bu versiya OpenSSL tələb etmir. Vite `@vitejs/plugin-basic-ssl` ilə dev sertifikatı avtomatik yaradır.

Terminalda görünən Network IP-ni aç:

```txt
https://LAPTOP_IP:5173
```

Məsələn:

```txt
https://192.168.0.4:5173
```

Brauzer sertifikat xəbərdarlığı göstərsə, development test üçün Advanced/Continue seç. Sonra kamera üçün Allow ver.

## Windows firewall

Telefon laptopa qoşula bilmirsə, Windows Firewall-da Node.js üçün Private network icazəsini ver. Hər iki cihaz eyni Wi-Fi-da olmalıdır.

## Rollar

Qeydiyyatda rol seç:

- student
- teacher
- admin

Meeting yaradan şəxs müəllim/owner kimi lövhəyə yaza bilir. Tələbələr müəllim icazəsi ilə yazır.


## Windows HTTPS camera fix

Əgər `Cannot find package '@vitejs/plugin-basic-ssl'` xətası çıxsa, layihə qovluğunda bunu işə salın:

```bash
npm run fix:https-deps
```

Sonra:

```bash
npm run dev:https
```

Windows-da iki kliklə işə salmaq üçün:

```text
scripts\run-https-windows.cmd
```

Telefon kamerası üçün `https://LAPTOP_IP:5173` açın. Sertifikat xəbərdarlığı çıxsa, development test üçün Advanced/Continue seçin və kameraya Allow verin.

## Windows npm timeout / HTTPS dependency fix

Əgər npm bu tip xəta versə:

```text
packages.applied-caas-gateway... ETIMEDOUT
Cannot find package '@vitejs/plugin-basic-ssl'
```

bu, npm registry-nin səhv/cache edilmiş ünvana baxmasıdır. PowerShell-də layihənin əsas qovluğunda yazın:

```bash
npm run fix:npm-registry
npm run fix:https-deps
npm run dev:https
```

Əgər yenə yükləmə dayanarsa:

```bash
npm config set registry https://registry.npmjs.org/
npm cache clean --force
rd /s /q client\node_modules
rd /s /q client\package-lock.json
npm install --prefix client
npm run dev:https
```

Telefon kamerası üçün `https://LAPTOP_IP:5173` açın və sertifikat xəbərdarlığında Advanced/Continue seçin.
