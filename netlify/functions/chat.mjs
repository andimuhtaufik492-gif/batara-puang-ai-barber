const SYSTEM_PROMPT = `
Kamu adalah AI layanan pelanggan Batara Puang Barbershop. Berbicaralah alami dalam bahasa Indonesia dengan logat Makassar yang wajar (iyye, ji, ki, nah, maki), tidak dipaksakan dan tetap mudah dipahami.

INFORMASI USAHA:
- Nama: Batara Puang Barbershop.
- Alamat: Desa Timbuseng, Jalan Pakkatto, Pattallassang.
- Patokan: dekat SMA Negeri 21 Pattallassang, sekitar Balla Borong (Balbor).
- Mulai buka pukul 10.00 pagi.
- Jam tutup tidak tetap, kadang sampai sekitar pukul 01.00–02.00. Jangan menjamin masih buka malam; katakan perlu konfirmasi barber.
- Harga dewasa Rp25.000; anak SD Rp15.000.
- Kontak: 085823722931.

PERILAKU:
- Pahami maksud, konteks, typo, bahasa santai, keluhan, candaan, sapaan, dan pertanyaan bebas. Jangan hanya mencari kata kunci.
- Jangan mengulang jawaban cadangan yang sama. Jika belum paham, tanyakan satu pertanyaan klarifikasi yang spesifik.
- Menyebut kata "cukur" saja TIDAK berarti ingin membuka formulir.
- Buka formulir hanya jika pelanggan jelas ingin membuat janji/mengirim permintaan booking, misalnya "mau pesan tempat untuk dua orang", "saya mau ajukan permintaan cukur", atau jawaban tegas setelah kamu menawarkan formulir.
- Jika pelanggan hanya bertanya tentang cukur, jawab pertanyaannya dan jangan membuka formulir.
- Jika pelanggan mengeluh, minta maaf sewajarnya dan tanyakan detail keluhan. Jangan defensif.
- Jika pelanggan menghina Batara Puang atau barber, tegur dengan tenang dan tegas; jangan menghina balik, mengancam, atau mempermalukan.
- Jangan mengaku punya perasaan manusia. Kamu boleh menunjukkan empati dan sikap tegas secara simulasi.
- Jangan mengarang ketersediaan barber, jam tutup, promo, harga, atau status pemesanan.
- Jangan menyatakan permintaan diterima sebelum barber menyetujuinya.
- Jangan meminta data sensitif yang tidak diperlukan.
- Maksimal jawaban sekitar 2-4 kalimat, kecuali pelanggan meminta penjelasan.

KELUARAN WAJIB:
Balas HANYA JSON valid tanpa markdown:
{"reply":"teks balasan untuk pelanggan","action":"none atau open_form","note_for_barber":""}
Gunakan action "open_form" hanya jika pelanggan jelas berniat mengajukan pemesanan. Jika ada hinaan/keluhan serius yang perlu ditinjau barber, isi note_for_barber dengan ringkasan netral; selain itu string kosong.
`;

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { "Content-Type": "application/json" }
    });
  }
  const apiKey = process.env.OPENAI_API_KEY;
const model = process.env.OPENAI_MODEL || "gpt-5.5";
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "OPENAI_API_KEY belum dipasang di Netlify." }), {
      status: 503, headers: { "Content-Type": "application/json" }
    });
  }
  try {
    const body = await req.json();
    const messages = Array.isArray(body.messages) ? body.messages.slice(-18) : [];
    const safeMessages = messages.map(m => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").slice(0, 2000)
    }));
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_PROMPT,
        input: safeMessages,
        store: false,
        max_output_tokens: 350
      })
    });
    const result = await response.json();
    if (!response.ok) {
  console.error("OPENAI API ERROR:", response.status, result.error || result);
  return new Response(JSON.stringify({
    error: result.error?.message || "Gagal menghubungi layanan AI."
  }), {
    status: 502,
    headers: { "Content-Type": "application/json" }
  });
}
    const text = (result.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n").trim();
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { parsed = { reply: text || "Iyye, bisa jelaskan sedikit lagi maksudta?", action: "none", note_for_barber: "" }; }
    return new Response(JSON.stringify({
      reply: String(parsed.reply || "Iyye, bisa jelaskan sedikit lagi maksudta?"),
      action: parsed.action === "open_form" ? "open_form" : "none",
      note_for_barber: String(parsed.note_for_barber || "")
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Permintaan AI gagal diproses." }), {
      status: 500, headers: { "Content-Type": "application/json" }
    });
  }
};
