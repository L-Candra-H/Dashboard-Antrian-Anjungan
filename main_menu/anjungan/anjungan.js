// Bersihkan prefix umum hasil scan barcode/QR jika ada
function normalizeIdentitas(raw) {
    return String(raw || '')
        .trim()
        .replace(/^(rm|no\.?\s*rm|nik|ktp)\s*[:=-]\s*/i, '');
}

// Step 1: Cari pasien
async function cariPasien(options = {}) {
    const fromScan = Boolean(options.fromScan);
    const identitasEl = document.getElementById('identitas');
    const tglLahirEl = document.getElementById('tgl_lahir');

    if (!identitasEl || !tglLahirEl) return;

    const identitas = normalizeIdentitas(identitasEl.value);
    identitasEl.value = identitas;
    const tglLahirInput = tglLahirEl.value.trim();

    if (!identitas) {
        return alert("Isi No. KTP atau RM");
    }
    if (!fromScan) {
        if (!tglLahirInput) {
            return alert("Isi Tanggal Lahir (dd/mm/yyyy)");
        }

        // Validasi format dd/mm/yyyy
        const regex = /^([0-2][0-9]|3[0-1])\/(0[1-9]|1[0-2])\/\d{4}$/;
        if (!regex.test(tglLahirInput)) {
            return alert("Format tanggal lahir harus dd/mm/yyyy");
        }
    }

    // Fungsi bantu untuk format tanggal dari yyyy-mm-dd -> dd-mm-yyyy
    function formatTanggal(isoDate) {
        if (!isoDate) return "-";
        const [yyyy, mm, dd] = isoDate.split("-");
        return `${dd}-${mm}-${yyyy}`;
    }

    try {
        // Kirim ke API; sertakan via_scan=1 bila dipicu dari scan kartu
        const params = new URLSearchParams({
            identitas,
            tgl_lahir: tglLahirInput
        });
        if (fromScan) {
            params.set('via_scan', '1');
        }

        const res = await fetch(`api_pasien.php?${params.toString()}`);
        if (!res.ok) throw new Error("HTTP error " + res.status);

        let data;
        try {
            data = await res.json();
        } catch (err) {
            throw new Error("Response bukan JSON valid");
        }

        if (!data || data.error) {
            alert(data?.error || "Pasien tidak ditemukan atau tanggal lahir salah");
            return;
        }

        // Simpan no_rkm_medis dan nm_pasien di sessionStorage
        sessionStorage.setItem("no_rkm_medis", data.no_rkm_medis);
        sessionStorage.setItem("nm_pasien", data.nm_pasien);

        // Tampilkan data pasien
        document.getElementById('dataPasien').innerHTML = `
            <h3>Data Pasien</h3>
            <table class="pasien-table">
                <tr><td class="label">No. Rekam Medis</td><td class="colon">:</td><td>${data.no_rkm_medis || "-"}</td></tr>
                <tr><td class="label">Nama Pasien</td><td class="colon">:</td><td>${data.nm_pasien || "-"}</td></tr>
                <tr><td class="label">No. KTP</td><td class="colon">:</td><td>${data.no_ktp || "-"}</td></tr>
                <tr><td class="label">Jenis Kelamin</td><td class="colon">:</td><td>${data.jk || "-"}</td></tr>
                <tr><td class="label">Tempat/Tgl Lahir</td><td class="colon">:</td>
                    <td>${data.tmp_lahir || "-"}, ${formatTanggal(data.tgl_lahir)}<br>
                    Umur : ${data.umur || "-"}</td></tr>
                <tr>
                  <td class="label">Alamat</td>
                  <td class="colon">:</td>
                  <td>
                    ${data.alamat || "-"}<br>
                    Kelurahan ${data.nama_kelurahan || ""}, 
                    Kecamatan ${data.nama_kecamatan || ""}, 
                    ${data.nama_kabupaten || ""}, 
                    ${data.nama_propinsi || ""}
                  </td>
                </tr>
                <tr><td class="label">No. Telp.</td><td class="colon">:</td><td>${data.no_tlp || "-"}</td></tr>
                <tr><td class="label">Pekerjaan</td><td class="colon">:</td><td>${data.pekerjaan || "-"}</td></tr>
                <tr><td class="label">Agama</td><td class="colon">:</td><td>${data.agama || "-"}</td></tr>
            </table>
        `;

        // Sembunyikan form input & judul utama, tampilkan layout berikutnya
        document.getElementById('formPasien').classList.add("hidden");
        document.getElementById('anjunganTitle').classList.add("hidden");
        document.getElementById('pasienPoli').classList.remove("hidden");

        loadPoli();
    } catch (e) {
        alert("Error cari pasien: " + e.message);
    }
}

// Step 2: Load daftar poli hari ini
async function loadPoli() {
    try {
        const res = await fetch("api_jadwal.php");
        if (!res.ok) throw new Error("HTTP error " + res.status);
        const jadwal = await res.json();

        const poliMap = new Map();
        jadwal.forEach(j => {
            poliMap.set(j.kd_poli, j.nm_poli);
        });

        let html = `
            <h3>Pilih Poli Tujuan</h3>
            <button class="btn-back" onclick="kembaliKeForm()">← Kembali</button>
            <div class='grid'>
        `;
        poliMap.forEach((nm_poli, kd_poli) => {
            html += `
                <div class="card" onclick="loadJadwalPoli('${kd_poli}')">
                    <h4>${nm_poli}</h4>
                </div>
            `;
        });
        html += "</div>";

        document.getElementById('jadwalPoli').innerHTML = html;
    } catch (e) {
        alert("Error load poli: " + e.message);
    }
}





// Step 3: Load jadwal dokter berdasarkan poli
async function loadJadwalPoli(kd_poli) {
    try {
        const res = await fetch(
            `api_jadwal.php?kd_poli=${encodeURIComponent(kd_poli)}`
        );

        if (!res.ok) {
            throw new Error("HTTP error " + res.status);
        }

        const jadwal = await res.json();

        // URL dasar lokasi foto dokter
        const baseFoto = '/webapps/penggajian/';

        // Fungsi untuk menyesuaikan lokasi foto
        function getFotoDokter(photo) {
            if (!photo) return '';

            let foto = String(photo).trim();

            if (
                foto === '' ||
                foto === 'pages/pegawai/photo/'
            ) {
                return '';
            }

            // Jika API mengembalikan URL lengkap pada server yang sama
            if (/^https?:\/\//i.test(foto)) {
                try {
                    const url = new URL(foto);

                    if (url.origin !== window.location.origin) {
                        return '';
                    }

                    foto = url.pathname;
                } catch (e) {
                    return '';
                }
            }

            // Hilangkan slash awal
            foto = foto.replace(/^\/+/, '');

            // Perbaiki path lama yang mengandung htdocs
            foto = foto.replace(/^htdocs\//, '');

            // Jika sudah menggunakan path lengkap webapps
            if (foto.startsWith('webapps/penggajian/')) {
                return '/' + foto;
            }

            // Jika database menyimpan path relatif
            if (foto.startsWith('pages/pegawai/photo/')) {
                return baseFoto + foto;
            }

            // Jika database hanya menyimpan nama file
            if (!foto.includes('/')) {
                return baseFoto + 'pages/pegawai/photo/' + foto;
            }

            return baseFoto + foto;
        }

        // Amankan teks yang ditampilkan dalam HTML
        function escapeHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, function(c) {
                return {
                    '&': '&',
                    '<': '<',
                    '>': '>',
                    '"': '"',
                    '"': '"',
                }[c];
            });
        }

        let html = `
            <h3>Jadwal Dokter Poli</h3>

            <button class="btn-back"
                    onclick="loadPoli()">
                ← Kembali ke Daftar Poli
            </button>

            <div class="grid">
        `;

        jadwal.forEach(j => {

            sessionStorage.setItem(
                "nm_dokter_" + j.kd_dokter,
                j.nm_dokter
            );

            sessionStorage.setItem(
                "nm_poli_" + j.kd_poli,
                j.nm_poli
            );

            // Ambil URL foto yang sudah disesuaikan
            const fotoDokter = getFotoDokter(j.photo);

            html += `
                <div class="card"
                     data-kd-dokter="${escapeHtml(j.kd_dokter)}"
                     data-kd-poli="${escapeHtml(j.kd_poli)}">

                    ${
                        fotoDokter
                        ? `<img src="${escapeHtml(fotoDokter)}"
                                alt="Foto Dokter"
                                onerror="this.style.display='none'">`
                        : ''
                    }

                    <div class="info">
                        <h4>${escapeHtml(j.nm_dokter)}</h4>

                        <p>
                            Poli: ${escapeHtml(j.nm_poli)}
                        </p>

                        <p>
                            Jam: ${escapeHtml(j.mulai)}
                            -
                            ${escapeHtml(j.selesai)}
                        </p>

                        <p>
                            Sisa Kuota:
                            <span class="kuota-merah">
                                ${escapeHtml(j.sisa_kuota)}
                            </span>
                        </p>
                    </div>

                </div>
            `;
        });

        html += "</div>";

        const container = document.getElementById('jadwalPoli');
        container.innerHTML = html;

        // Klik kartu dokter untuk memilih jenis bayar
        container.querySelectorAll('.card[data-kd-dokter]').forEach(card => {
            card.addEventListener('click', function() {
                loadPenjab(
                    this.dataset.kdDokter,
                    this.dataset.kdPoli
                );
            });
        });

    } catch (e) {
        alert("Error load jadwal poli: " + e.message);
    }
}

// Step 3.5: Load Penjamin / Jenis Bayar
async function loadPenjab(kd_dokter, kd_poli) {
    try {
        const res = await fetch("api_penjab.php");
        if (!res.ok) throw new Error("HTTP error " + res.status);
        const penjabList = await res.json();

        let html = `
            <h3>Pilih Jenis Bayar / Penjamin</h3>
            <button class="btn-back" onclick="loadJadwalPoli('${kd_poli}')">← Kembali ke Jadwal Dokter</button>
            <div class='grid' style="margin-top: 20px;">
        `;

        penjabList.forEach(p => {
            html += `
                <div class="card" style="text-align: center; padding: 25px 10px;" onclick="daftar('${kd_dokter}', '${kd_poli}', '${p.kd_pj}', '${p.png_jawab}')">
                    <h4 style="margin: 0;">${p.png_jawab}</h4>
                </div>
            `;
        });
        html += "</div>";

        document.getElementById('jadwalPoli').innerHTML = html;
    } catch (e) {
        alert("Error load penjamin: " + e.message);
    }
}

// Step 4: Draft registrasi
async function daftar(kd_dokter, kd_poli, kd_pj, nm_pj) {
    const no_rkm = sessionStorage.getItem("no_rkm_medis");

    if (!no_rkm || !kd_pj) {
        alert("Data pasien atau jenis bayar tidak valid.");
        return;
    }

    const nm_dokter = sessionStorage.getItem("nm_dokter_" + kd_dokter) || kd_dokter;
    const nm_poli = sessionStorage.getItem("nm_poli_" + kd_poli) || kd_poli;
    const nm_pasien = sessionStorage.getItem("nm_pasien");

    // Simpan kd_pj ke session untuk digunakan di fungsi simpan
    sessionStorage.setItem("draft_kd_pj", kd_pj);
    sessionStorage.setItem("draft_kd_dokter", kd_dokter);
    sessionStorage.setItem("draft_kd_poli", kd_poli);

    const data = { nm_pasien, nm_dokter, nm_poli, nm_pj };

    tampilkanDraft(data);
}

function tampilkanDraft(data) {
    const html = `
      <div class="box">
        <h3>Draft Bukti Registrasi</h3>
        <table>
          <tr><td>Nama Pasien</td><td>:</td><td>${data.nm_pasien}</td></tr>
          <tr><td>Poli</td><td>:</td><td>${data.nm_poli}</td></tr>
          <tr><td>Dokter</td><td>:</td><td>${data.nm_dokter}</td></tr>
          <tr><td>Jenis Bayar</td><td>:</td><td><strong style="color:#ffd700;">${data.nm_pj}</strong></td></tr>
          <tr><td>Jam Daftar</td><td>:</td><td>${new Date().toLocaleTimeString("id-ID", { hour12: false })}</td></tr>
        </table>

        <p style="margin-top:15px; font-weight:bold; color:white;">
          ⚠ Mohon periksa kembali data di atas.  
          Dengan menekan tombol <i>Simpan & Cetak</i>, Anda menyatakan bahwa data registrasi sudah benar.
        </p>

        <div style="text-align:center; margin-top:20px;">
          <button class="btn-back" onclick="editForm()">⬅ Kembali</button>
          <button style="margin-left:10px; padding:10px 18px; border-radius:30px; border:none; background: linear-gradient(135deg, #27ae60, #2ecc71); color:#fff; font-weight:bold; cursor:pointer;" onclick="simpanRegistrasi()">💾 Simpan & Cetak</button>
        </div>
      </div>
    `;
    document.getElementById("draftBukti").innerHTML = html;
    document.getElementById("pasienPoli").classList.add("hidden");
    document.getElementById("draftBukti").classList.remove("hidden");
}

function editForm() {
    document.getElementById("draftBukti").classList.add("hidden");
    document.getElementById("pasienPoli").classList.remove("hidden");
}

async function simpanRegistrasi() {
    try {
        const kd_dokter = sessionStorage.getItem("draft_kd_dokter");
        const kd_poli = sessionStorage.getItem("draft_kd_poli");
        const no_rkm = sessionStorage.getItem("no_rkm_medis");
        const kd_pj = sessionStorage.getItem("draft_kd_pj");

        const params = new URLSearchParams({
            kd_dokter,
            kd_poli,
            no_rkm_medis: no_rkm,
            kd_pj
        });
        const res = await fetch(`api_registrasi.php?${params.toString()}`);
        if (!res.ok) throw new Error("HTTP error " + res.status);
        const reg = await res.json();

        if (reg.error) {
            alert("Registrasi gagal: " + reg.error);
            return;
        }

        // Arahkan ke cetak_bukti.php
        window.location.href = `cetak_bukti.php?no_rawat=${encodeURIComponent(reg.no_rawat)}`;
    } catch (e) {
        alert("Error simpan registrasi: " + e.message);
    }
}

// Step khusus: Ambil Antrian Loket
async function ambilAntrianLoket() {
    try {
        const res = await fetch("../antrian/get_last_loket.php");
        if (!res.ok) throw new Error("HTTP error " + res.status);
        const data = await res.json();

        if (data.status !== "ok") {
            alert(data.message || "Belum ada antrian");
            return;
        }

        // isi nomor antrian
        document.getElementById("nomorLoket").innerText = data.nomor;

        // set link cetak
        document.getElementById("btnCetakLoket").href =
            `cetak_antrian_loket.php?nomor=${encodeURIComponent(data.nomor)}&tanggal=${encodeURIComponent(data.tanggal || '')}&jam=${encodeURIComponent(data.jam || '')}`;

        // tampilkan section antrian
        document.getElementById("formPasien").classList.add("hidden");
        document.getElementById("anjunganTitle").classList.add("hidden");
        document.getElementById("antrianLoket").classList.remove("hidden");
    } catch (e) {
        alert("Error ambil antrian: " + e.message);
    }
}

function kembaliKeForm() {
    // sembunyikan semua section antrian
    document.getElementById('antrianLoket').classList.add("hidden");
    document.getElementById('pasienPoli').classList.add("hidden");

    // tampilkan kembali form pasien / menu awal
    document.getElementById('formPasien').classList.remove("hidden");
    document.getElementById('anjunganTitle').classList.remove("hidden");

    // reset input identitas & tanggal lahir
    const identitasEl = document.getElementById('identitas');
    const tglLahirEl = document.getElementById('tgl_lahir');
    if (identitasEl) identitasEl.value = "";
    if (tglLahirEl) tglLahirEl.value = "";

    // kosongkan nomor antrian agar tidak tersisa di layar
    document.getElementById('nomorLoket').innerText = "";

    // bersihkan sessionStorage
    sessionStorage.clear();

    // Kembalikan fokus untuk scan USB HID berikutnya
    setTimeout(() => identitasEl?.focus(), 50);
}