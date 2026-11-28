import streamlit as st
import pickle
import re
import pandas as pd

# ==========================================
# 1. KONFIGURASI HALAMAN (MODERN)
# ==========================================
st.set_page_config(
    page_title="AI Lab BRMP",
    page_icon="🌾",
    layout="centered"
)

# CSS Kustom untuk mempercantik tampilan agar sesuai web BRMP
st.markdown("""
<style>
    /* Warna header */
    .title { color: #255736; font-family: 'Manrope', sans-serif; font-weight: 600; font-size: 2.5rem; margin-bottom: 0px;}
    .subtitle { color: #5C6F57; font-family: 'DM Sans', sans-serif; font-size: 1rem; margin-bottom: 2rem;}
    
    /* Kotak hasil prediksi */
    .result-box {
        background-color: #E4F0D4; 
        padding: 20px; 
        border-radius: 12px; 
        border-left: 5px solid #255736;
        margin-top: 20px;
    }
    .result-text { color: #1E452B; font-weight: bold; font-size: 1.2rem; margin: 0;}
    
    /* Tombol */
    .stButton>button {
        background-color: #255736;
        color: white;
        border-radius: 8px;
        font-weight: 600;
        width: 100%;
        border: none;
        padding: 10px;
    }
    .stButton>button:hover {
        background-color: #1E452B;
        color: white;
    }
</style>
""", unsafe_allow_html=True)

# ==========================================
# 2. LOAD MODEL AI
# ==========================================
@st.cache_resource
def load_model():
    try:
        with open('model_nlp_brmp.pkl', 'rb') as f:
            return pickle.load(f)
    except Exception as e:
        st.error(f"Gagal memuat model: {e}")
        return None

model = load_model()

def clean_text(text):
    text = str(text).lower()
    text = re.sub(r'[^a-z\s]', '', text) 
    return text

# ==========================================
# 3. ANTARMUKA WEB MODERN
# ==========================================
st.markdown('<h1 class="title">🌾 AI Klasifikasi Masalah</h1>', unsafe_allow_html=True)
st.markdown('<p class="subtitle">Sistem cerdas untuk mengelompokkan laporan permasalahan lapangan BRMP secara otomatis.</p>', unsafe_allow_html=True)

st.divider()

# Input
with st.container():
    st.markdown("**Masukkan deskripsi permasalahan lapangan:**")
    input_text = st.text_area(
        label="Input Teks", 
        label_visibility="collapsed",
        placeholder="Contoh: Kendala yang dihadapi adalah masih tingginya curah hujan sehingga menghambat olah tanah...",
        height=120
    )
    
    if st.button("Analisis dengan AI ✨"):
        if input_text.strip() == "":
            st.warning("⚠️ Teks tidak boleh kosong!")
        else:
            with st.spinner("AI sedang menganalisis..."):
                # Prediksi
                teks_bersih = clean_text(input_text)
                prediksi = model.predict([teks_bersih])[0]
                probabilitas = model.predict_proba([teks_bersih])[0]
                classes = model.classes_
                
                # Tampilkan Hasil Kategori (Kotak Hijau)
                st.markdown(f'''
                    <div class="result-box">
                        <p class="result-text">Kategori Terdeteksi:</p>
                        <h2 style="color: #255736; margin: 0; padding-bottom: 10px;">{prediksi}</h2>
                    </div>
                ''', unsafe_allow_html=True)
                
                st.write("") # Spasi
                
                # Tampilkan Grafik Batang Probabilitas
                st.markdown("**Tingkat Keyakinan Model (Probability):**")
                
                # Buat dataframe untuk grafik
                df_prob = pd.DataFrame({
                    'Kategori': classes,
                    'Persentase (%)': probabilitas * 100
                }).sort_values(by='Persentase (%)', ascending=False)
                
                # Tampilkan Bar Chart
                st.bar_chart(df_prob.set_index('Kategori'), color="#849E00", height=250)