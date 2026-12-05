"use client";
import React from "react";
import { AlertTriangle, HelpCircle, Award, Users, ShieldCheck } from "lucide-react";

// Her kart: başlık, ekrandaki yol, adımlar ([metin, ...kalın düğme adları]) ve uyarı notu.
// Adımlarda **...** arasındaki kısım kalın yazılır.
const PREPARE = [
  {
    title: "Turnuva oluştur",
    path: "Sol menü → Turnuva Oluştur",
    steps: ["Ad ve tur sayısını (1–15) yaz", "İstersen ek veri alanı ekle", "**Başlat**", "**Yönetime Git**, sistemi seç: İsviçre veya Döner"]
  },
  {
    title: "Oyuncu ekle",
    path: "Turnuva → Oyuncu Kaydı",
    steps: ["Tek tek: **Sisteme Kaydet**", "Toplu: **Excel Sihirbazını Aç** veya **Excel'den Yapıştır**", "Ad biçimini ve sütunları seç", "Önizle, düzelt, **Aktar**"],
    note: "Eşleştirmeden sonra liste kilitlenir."
  },
  {
    title: "Hakem ekle",
    path: "Sol menü → Hakem Listesi",
    steps: ["**+ Hakem ekle**: ad, e-posta, şifre, telefon", "Toplu: **Excel sihirbazı** veya **Excel'den yapıştır**", "**WhatsApp** ile giriş adresini gönder", "Şifreyi ayrıca ilet"]
  },
  {
    title: "Hakem ata ve yönet",
    path: "Hakem Listesi → hakeme tıkla",
    steps: ["Turnuvayı işaretle", "Masaları yaz: 1, 2", "Düzenle, şifre ata, askıya al veya sil", "Birden fazla hakemi seçip toplu ata"],
    note: "Masa boşsa hakem tüm masaları görür."
  }
];

const MATCH_DAY = [
  {
    title: "Tur eşleştir",
    path: "Turnuva → Eşleştirmeler",
    steps: ["**Turu Eşleştir**", "Sonuçları izle veya gir", "Gelmeyen sporcuyu silme, **çıkar**", "**Sıralama** sekmesi ve **İndir**"],
    note: "Yalnızca son tur değiştirilebilir."
  },
  {
    title: "Hakem girişi",
    path: "Ana sayfa → Hakem Girişi",
    steps: ["E-posta ve geçici şifreyle gir", "İlk girişte yeni şifre belirle", "Turnuvanı seç", "Gerekirse ihtar ver, **Sonuç Girişi** yap"],
    note: "Koordinatör çıkış yaparsa sistem kilitlenir."
  },
  {
    title: "Portalı aç",
    path: "Sol menü → Portal Ayarları",
    steps: ["Özel kod yaz (örnek: denizli20)", "**Linki Kopyala** ve paylaş", "Turnuva → **İzleyici Ayarı**", "Anlık, Onaylı veya Tur Sonu seç"],
    note: "Yeni turnuvada yayın kapalıdır."
  },
  {
    title: "İzleyici ve veli",
    path: "Ana sayfa veya paylaşılan link",
    steps: ["Erişim kodunu yaz", "Turnuvayı seç", "**Sıralama** veya **Maçlar**", "İsim ya da kurum ara"],
    note: "Hesap gerekmez."
  }
];

const PROBLEMS = [
  ["Hakem turnuvayı görmüyor", "Atamayı kontrol edin."],
  ["Hakem masayı görmüyor", "Masa numarasını kontrol edin."],
  ["Sistem Kilitli", "Koordinatör yeniden giriş yapsın."],
  ["Yayın kapalı", "İzleyici Ayarı'ndan yayını açın."],
  ["Oyuncu eklenmiyor", "Eşleştirme yapılmış olabilir."],
  ["Deneme sürümü", "1 turnuva, 12 oyuncu, 2 hakem, 2 tur; Excel yükleme kapalı."]
];

const SECTIONS = [
  ["hazirlik", "Koordinatör"],
  ["turnuva-gunu", "Turnuva günü"],
  ["sorunlar", "Sık sorunlar"],
  ["kurallar", "Kurallar"]
];

const bold = (text) =>
  text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

function Heading({ children, color }) {
  return <h3 className={`text-lg font-black text-slate-800 border-l-4 pl-3 ${color}`}>{children}</h3>;
}

function Cards({ items, start }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-3">
      {items.map((card, i) => (
        <div key={card.title} className="flex flex-col bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex gap-3">
            <span className="w-8 h-8 shrink-0 rounded-xl bg-slate-800 text-white font-black flex items-center justify-center">
              {start + i}
            </span>
            <div>
              <h4 className="font-black text-slate-800">{card.title}</h4>
              <p className="text-xs text-slate-500">{card.path}</p>
            </div>
          </div>
          <ol className="list-decimal pl-5 my-3 space-y-1.5 text-sm text-slate-700">
            {card.steps.map(step => <li key={step}>{bold(step)}</li>)}
          </ol>
          {card.note && (
            <p className="mt-auto p-2.5 rounded-xl bg-amber-100 text-xs text-slate-800">{card.note}</p>
          )}
        </div>
      ))}
    </div>
  );
}

export default function GuidePage() {
  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-16 text-left animate-in fade-in">
      <div className="bg-emerald-900 text-white p-7 rounded-3xl">
        <h2 className="text-3xl font-black tracking-tight mb-4">Nasıl Kullanılır?</h2>
        <nav aria-label="Bölümler" className="flex flex-wrap gap-2">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="px-4 py-3 rounded-full bg-white/15 hover:bg-white/25 text-sm">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <section id="hazirlik" className="space-y-3 scroll-mt-4">
        <Heading color="border-indigo-600">Koordinatör: turnuva hazırlığı</Heading>
        <Cards items={PREPARE} start={1} />
      </section>

      <section id="turnuva-gunu" className="space-y-3 scroll-mt-4">
        <Heading color="border-emerald-600">Turnuva günü</Heading>
        <Cards items={MATCH_DAY} start={PREPARE.length + 1} />
      </section>

      <section id="sorunlar" className="space-y-3 scroll-mt-4">
        <Heading color="border-amber-600">Sık sorunlar</Heading>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PROBLEMS.map(([title, fix]) => (
            <div key={title} className="bg-white p-4 rounded-2xl border border-slate-200 text-sm text-slate-700">
              <p className="font-black text-slate-800">{title}</p>
              <p>{fix}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="kurallar" className="space-y-3 scroll-mt-4">
        <Heading color="border-emerald-900">Eşleştirme ve eşitlik bozma kuralları</Heading>
        <details className="bg-white rounded-2xl border border-slate-200">
          <summary className="p-4 font-bold text-slate-800 cursor-pointer">Kaç sporcuya kaç tur?</summary>
          <div className="px-3 pb-3">
{/* 1. Sistem ve Tur Sayısı */}
      <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <Users className="text-emerald-700" size={22} />
          <h3 className="text-xl font-black text-slate-800">1. Kaç Sporcuya En Az Kaç Tur?</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-emerald-950 text-white text-left">
                <th className="p-3 rounded-tl-xl font-black">Sporcu Sayısı</th>
                <th className="p-3 font-black">Önerilen Sistem</th>
                <th className="p-3 rounded-tr-xl font-black">Tur Sayısı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-bold text-slate-700">
              <tr className="bg-amber-50/50">
                <td className="p-3">10&apos;dan az</td>
                <td className="p-3">Döner (Berger) sistem</td>
                <td className="p-3 text-amber-700">Herkes herkesle (N çiftse N-1, tekse N tur)</td>
              </tr>
              <tr>
                <td className="p-3">10 – 16 sporcu</td>
                <td className="p-3">İsviçre sistemi</td>
                <td className="p-3 text-emerald-700">En az 4 tur (5 tur önerilir)</td>
              </tr>
              <tr>
                <td className="p-3">17 – 32 sporcu</td>
                <td className="p-3">İsviçre sistemi</td>
                <td className="p-3 text-emerald-700">En az 5 tur (30 sporcuda 6 tur idealdir)</td>
              </tr>
              <tr>
                <td className="p-3">33 – 64 sporcu</td>
                <td className="p-3">İsviçre sistemi</td>
                <td className="p-3 text-emerald-700">En az 6 tur</td>
              </tr>
              <tr>
                <td className="p-3">64&apos;ün üstü</td>
                <td className="p-3">İsviçre sistemi</td>
                <td className="p-3 text-emerald-700">En az 7 tur (7&apos;den sonra 9 tur)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 font-medium">
          Not: 1. tur eşleştirmesi yapıldıktan sonra sistem ve tur sayısı kilitlenir; değiştirmek için yalnızca eşleştirme yapılmamış olmalıdır.
        </p>
      </div>
          </div>
        </details>
        <details className="bg-white rounded-2xl border border-slate-200">
          <summary className="p-4 font-bold text-slate-800 cursor-pointer">İsviçre ve Döner eşitlik bozma</summary>
          <div className="px-3 pb-3">
{/* 2. Eşitlik Bozma Sıraları */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Award className="text-indigo-600" size={20} />
            <h3 className="text-lg font-black text-slate-800">İsviçre Sistemi</h3>
          </div>
          <ol className="space-y-2 text-xs font-bold text-slate-700 list-decimal list-inside">
            <li><span className="text-slate-900">Buchholz-1 (BH-1):</span> Rakiplerin puanları toplamı, en düşük puanlı rakip çıkarılır.</li>
            <li><span className="text-slate-900">Sonneborn-Berger (SB):</span> Yendiğin rakiplerin tam puanı + berabere kaldıklarının yarısı.</li>
            <li><span className="text-slate-900">Buchholz Buchholzu (BHBH):</span> Rakiplerin kendi Buchholz değerlerinin toplamı.</li>
            <li><span className="text-slate-900">Aralarındaki Maç (DE):</span> Eşitler birbirleriyle oynadıysa kazanan önde.</li>
            <li><span className="text-slate-900">Galibiyet Sayısı (WIN):</span> Hükmen galibiyet hariç (BAY sayılır).</li>
            <li><span className="text-slate-900">Kura:</span> Tüm ölçütler eşitse başhakem kura çeker.</li>
          </ol>
        </div>

        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="text-emerald-600" size={20} />
            <h3 className="text-lg font-black text-slate-800">Döner (Berger) Sistem</h3>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Döner sistemde herkes aynı rakiplerle oynadığı için Buchholz kullanılmaz.
          </p>
          <ol className="space-y-2 text-xs font-bold text-slate-700 list-decimal list-inside">
            <li><span className="text-slate-900">Aralarındaki Maç (DE):</span> Eş puan grubundaki sporcuların kendi aralarındaki sonuçları.</li>
            <li><span className="text-slate-900">Sonneborn-Berger (SB):</span> Yendiklerinin puanı + berabere kaldıklarının yarısı.</li>
            <li><span className="text-slate-900">Galibiyet Sayısı (WIN):</span> Hükmen ve BAY hariç gerçek galibiyetler.</li>
            <li><span className="text-slate-900">Kura:</span> Eşitlik sürerse tutanakla kura çekilir.</li>
          </ol>
        </div>
      </div>
          </div>
        </details>
        <details className="bg-white rounded-2xl border border-slate-200">
          <summary className="p-4 font-bold text-slate-800 cursor-pointer">BAY ve gelmeyen sporcu</summary>
          <div className="px-3 pb-3">
{/* 3. Bay ve Gelmeyen Sporcu Kuralları */}
      <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <HelpCircle className="text-amber-600" size={22} />
          <h3 className="text-xl font-black text-slate-800">3. BAY ve Gelmeyen Sporcu Kuralları</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 font-medium leading-relaxed">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="font-black text-slate-900 mb-1">BAY Geçen Sporcu</p>
            <p>
              Bir sporcu en fazla 1 kez BAY geçer (1 puan alır). Kendi Buchholz hesabında o tur için <b>hayali rakip</b> (tur öncesi puan + ½ × kalan tur) kullanılır. Rakiplerinin Buchholz hesabında ise BAY turu 1 değil <b>½</b> sayılır.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="font-black text-slate-900 mb-1">Gelmeyen / Çıkarılan Sporcu</p>
            <p>
              Gelmeyen sporcunun oynanmayan turu hükmen yenilgi sayılır ve rakibi 1 puan alır (hükmen galibiyet WIN sayılmaz). Üst üste gelmeyen sporcu silinmemeli, <b>&quot;Çıkar&quot;</b> ile turnuva dışı bırakılmalıdır; böylece önceki turlardaki rakiplerinin eşitlik bozması bozulmaz.
            </p>
          </div>
        </div>
      </div>
          </div>
        </details>
        <details className="bg-white rounded-2xl border border-slate-200">
          <summary className="p-4 font-bold text-slate-800 cursor-pointer">Dikkat edilecek 4 hata</summary>
          <div className="px-3 pb-3">
{/* 4. Dikkat Edilecek 4 Hata */}
      <div className="bg-rose-50/70 p-8 rounded-[2.5rem] border border-rose-100 space-y-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="text-rose-600" size={22} />
          <h3 className="text-xl font-black text-rose-950">4. Eşitlik Bozmayı Bozan 4 Hata</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-medium text-rose-950/90">
          <div className="bg-white p-4 rounded-2xl border border-rose-100">
            <p className="font-black mb-1">1. Gelmeyeni &quot;Sporcu Sil&quot; ile silmek</p>
            <p>Oynadığı turlar da silinir ve rakiplerinin Buchholz / SB değerleri değişir. Doğrusu: <b>Sporcuyu çıkart</b>.</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-rose-100">
            <p className="font-black mb-1">2. Bir sonucu yanlış girmek</p>
            <p>Yalnızca iki sporcuyu değil, onların bütün rakiplerinin eşitlik bozmalarını etkiler.</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-rose-100">
            <p className="font-black mb-1">3. Parametreyi ters girmek</p>
            <p>BH-1&apos;de en düşük rakip çıkarılır; en yüksek rakip çıkarılırsa sıralama tamamen bozulur.</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-rose-100">
            <p className="font-black mb-1">4. Ara sıralamayı kesin sanmak</p>
            <p>Rakipler oynadıkça Buchholz ve BHBH her turda artar; kesin sıralama son turdan sonra oluşur.</p>
          </div>
        </div>
      </div>
          </div>
        </details>
      </section>
    </div>
  );
}
