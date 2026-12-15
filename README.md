This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Tur 3D Rumah 2

Dari [detail Rumah 2](http://localhost:3000/property/2), pilih **Tur Virtual 3D**. Mode **Eksterior** menyediakan kamera orbit dan sudut pandang udara. **Denah 3D** menampilkan lantai pilihan dengan label ruangan yang bisa diklik. Mode **Jelajahi** mendukung WASD, Shift untuk berlari, joystick layar sentuh, benturan dinding, serta perpindahan lantai lewat tangga.

- **Amati, Tiru, Modifikasi.** Delapan foto listing di [public/images/rumah-2](./public/images/rumah-2) menjadi acuan fasad, interior, dan teras. Kontrol kamera mengikuti pola tur rumah lain di repositori ini. Dimensi serta tata ruang yang tidak terlihat di foto diperkirakan.
- **Pemetaan tekstur dan shading.** Model Blender memberi koordinat UV pada batu, kayu, kain kasur, dan keramik. Tekstur albedo serta normal map batu tertanam di GLB. Viewer Three.js memakai pencahayaan hemisfer, cahaya matahari dengan bayangan, dan lampu pengisi yang mengikuti kamera saat menjelajah.
- **Kontrol tur.** Pintu depan dua daun dapat dibuka dari panel. Panel juga mengatur jam, lampu interior, atap, kualitas render, serta furnitur dan finishing pada lima ruangan. Lingkungan berupa geometri instans dan animasi opsional yang berhenti saat pengunjung menggerakkan kamera atau masuk ke mode Denah 3D dan Jelajahi.
- **Penggunaan AI.** OpenAI Codex membantu membandingkan model Rumah 2 dengan foto, menyusun skrip Blender untuk geometri dan tekstur prosedural, serta mengimplementasikan dan menguji kontrol tur Three.js. Foto acuan berasal dari listing properti.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
