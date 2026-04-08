import pypdf

try:
    reader = pypdf.PdfReader('_Cahier des Charges site d&d joueur.pdf')
    text = ''.join(page.extract_text() for page in reader.pages)
    with open('parsed_cahier.txt', 'w', encoding='utf-8') as f:
        f.write(text)
except Exception as e:
    print(f"Error: {e}")
