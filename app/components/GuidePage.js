"use client";
import React from "react";
import { BookOpen, AlertTriangle, HelpCircle, Award, Users, ShieldCheck } from "lucide-react";

export default function GuidePage() {
  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16 text-left animate-in fade-in">
      {/* Başlık */}
      <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 text-white p-10 rounded-[3rem] shadow-xl">
        <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 mb-3">
          TAZOF &amp; FIDE Rehberi
        </span>
        <h2 className="text-4xl font-black tracking-tight mb-2">Nasıl Kullanılır? · Eşlendirme ve Eşitlik Bozma</h2>
        <p className="text-sm text-emerald-100/80 max-w-2xl">
          Turnuva sistem seçimi, tur sayısı, eşitlik bozma (BH-1, SB, BHBH, DE, WIN) ve bay / gelmeyen sporcu kuralları özeti.
        </p>
      </div>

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

      {/* 2. Eşitlik Bozma Sıraları */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Award className="text-indigo-600" size={20} />
            <h3 className="text-lg font-black text-slate-800">İsviçre Sistemi (TAZOF md. 3.4.1)</h3>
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
            <h3 className="text-lg font-black text-slate-800">Döner (Berger) Sistem (TAZOF md. 3.4.2)</h3>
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
  );
}
