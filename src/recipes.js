// Yemek listesi. Ana malzemeler yazilir; tuz, su, baharat, sivi/kizartma yagi ve seker evde var sayilir.
// Bicim: 'Yemek adi|malzeme, malzeme, ...'
const RAW = `
Menemen|Yumurta, Domates, Zeytinyağı, Ekmek
Peynirli omlet|Yumurta, Beyaz peynir, Süt
Tavuklu pilav|Tavuk göğsü, Pirinç, Zeytinyağı
Domatesli makarna|Makarna, Domates, Zeytinyağı, Beyaz peynir
Cacık ve pilav|Yoğurt, Salatalık, Pirinç
Tavuk sote|Tavuk göğsü, Domates, Zeytinyağı
Kahvaltı tabağı|Yumurta, Beyaz peynir, Zeytin, Domates, Salatalık, Ekmek
Sebzeli tavuk güveç|Tavuk göğsü, Dondurulmuş sebze, Domates, Zeytinyağı
Sütlaç|Süt, Pirinç
Sebzeli makarna|Makarna, Dondurulmuş sebze, Zeytinyağı
Yoğurtlu tavuk|Tavuk göğsü, Yoğurt, Zeytinyağı
Sebzeli pilav|Pirinç, Dondurulmuş sebze, Zeytinyağı
Peynirli tost|Ekmek, Beyaz peynir
Yoğurtlu makarna|Makarna, Yoğurt, Zeytinyağı
Çoban salata|Domates, Salatalık, Zeytin, Zeytinyağı
Sebzeli omlet|Yumurta, Dondurulmuş sebze
Tavuklu makarna|Tavuk göğsü, Makarna, Zeytinyağı
Yumurtalı ekmek|Yumurta, Ekmek, Süt
Tavuklu salata|Tavuk göğsü, Salatalık, Domates, Zeytinyağı
Peynirli makarna|Makarna, Beyaz peynir, Süt
Domatesli pilav|Pirinç, Domates, Zeytinyağı
Tavuk ve sebze|Tavuk göğsü, Dondurulmuş sebze
Mercimek çorbası|Mercimek, Soğan, Havuç
Ezogelin çorbası|Mercimek, Bulgur, Soğan, Salça
Domates çorbası|Domates, Un, Süt
Tarhana çorbası|Tarhana, Domates
Yayla çorbası|Yoğurt, Pirinç, Yumurta
Şehriyeli tavuk çorbası|Tavuk göğsü, Şehriye, Havuç
Sebze çorbası|Dondurulmuş sebze, Patates
Düğün çorbası|Et, Un, Yoğurt, Yumurta
Mantı|Mantı, Yoğurt, Salça
Kuru fasulye|Kuru fasulye, Soğan, Salça
Nohut yemeği|Nohut, Et, Soğan
Taze fasulye|Taze fasulye, Domates, Soğan, Zeytinyağı
Etli türlü|Et, Patlıcan, Kabak, Biber, Domates, Patates
Karnıyarık|Patlıcan, Kıyma, Domates, Biber, Soğan
Musakka|Patlıcan, Kıyma, Domates, Soğan
İmam bayıldı|Patlıcan, Soğan, Domates, Zeytinyağı
Patlıcan kebabı|Patlıcan, Kıyma, Domates
Kabak mücver|Kabak, Yumurta, Un, Beyaz peynir
Kabak yemeği|Kabak, Soğan, Domates, Zeytinyağı
Ispanak yemeği|Ispanak, Soğan, Pirinç
Ispanaklı börek|Yufka, Ispanak, Beyaz peynir, Yumurta
Peynirli börek|Yufka, Beyaz peynir, Yumurta, Süt
Su böreği|Yufka, Beyaz peynir, Yumurta, Süt
Peynirli gözleme|Un, Beyaz peynir
Patatesli gözleme|Un, Patates
Patates oturtma|Patates, Kıyma, Domates
Patates yemeği|Patates, Soğan, Domates
Patates kızartması|Patates
Patates salatası|Patates, Soğan
Karnabahar yemeği|Karnabahar, Domates, Soğan
Karnabahar kızartması|Karnabahar, Yumurta, Un
Pırasa yemeği|Pırasa, Havuç, Pirinç
Zeytinyağlı enginar|Enginar, Havuç
Zeytinyağlı barbunya|Barbunya, Soğan, Domates
Zeytinyağlı yaprak sarma|Yaprak, Pirinç, Soğan
Etli yaprak sarma|Yaprak, Kıyma, Pirinç
Lahana sarması|Lahana, Kıyma, Pirinç
Biber dolması|Biber, Pirinç, Soğan, Domates
Domates dolması|Domates, Pirinç, Soğan
Etli biber dolması|Biber, Kıyma, Pirinç
Kabak dolması|Kabak, Kıyma, Pirinç
Kıymalı makarna|Makarna, Kıyma, Domates
Fırında makarna|Makarna, Süt, Kaşar, Yumurta
Makarna salatası|Makarna, Mısır, Salatalık, Yoğurt
Mercimek köftesi|Mercimek, Bulgur, Soğan
İçli köfte|Bulgur, Kıyma, Soğan
Izgara köfte|Kıyma, Soğan, Ekmek
Kuru köfte|Kıyma, Soğan, Ekmek, Yumurta
İzmir köfte|Kıyma, Patates, Domates, Biber
Fırında tavuk ve patates|Tavuk but, Patates, Salça
Tavuk şiş|Tavuk göğsü, Biber, Yoğurt
Tavuk dürüm|Tavuk göğsü, Lavaş, Domates
Nohutlu tavuklu pilav|Tavuk göğsü, Pirinç, Nohut
Hünkar beğendi|Et, Patlıcan, Süt, Un
Et sote|Et, Biber, Domates, Soğan
Kavurma|Et, Soğan
Orman kebabı|Et, Patates, Havuç, Bezelye
Tas kebabı|Et, Patates, Havuç, Soğan
Adana kebap|Kıyma, Biber
Etli pilav|Et, Pirinç
Nohutlu pilav|Pirinç, Nohut
Bulgur pilavı|Bulgur, Domates, Soğan, Biber
Şehriyeli pilav|Pirinç, Şehriye
Kısır|Bulgur, Domates, Salça
Fasulye pilaki|Kuru fasulye, Havuç, Patates
Sucuklu yumurta|Sucuk, Yumurta
Sahanda yumurta|Yumurta
Kaşarlı omlet|Yumurta, Kaşar
Haşlanmış yumurta ve peynir|Yumurta, Beyaz peynir, Zeytin
Pişi|Un, Yumurta, Süt
Krep|Un, Süt, Yumurta
Pankek|Un, Süt, Yumurta
Kaşarlı tost|Ekmek, Kaşar
Sucuklu tost|Ekmek, Sucuk, Kaşar
Mevsim salata|Domates, Salatalık, Marul
Piyaz|Kuru fasulye, Soğan
Havuç tarator|Havuç, Yoğurt
Haydari|Yoğurt, Beyaz peynir
Patlıcan salatası|Patlıcan, Yoğurt
Közlenmiş patlıcan ve biber|Patlıcan, Biber
Gavurdağı salatası|Domates, Ceviz, Soğan
Ton balıklı salata|Ton balığı, Marul, Mısır
Yoğurtlu ıspanak|Ispanak, Yoğurt
Fırında balık|Balık, Limon
Hamsi tava|Hamsi, Mısır unu
Balık ekmek|Balık, Ekmek, Soğan
Ton balıklı makarna|Makarna, Ton balığı, Domates
Irmik helvası|Irmik, Süt, Tereyağı
Un helvası|Un, Tereyağı, Süt
Muhallebi|Süt, Nişasta
Kazandibi|Süt, Nişasta
Revani|Irmik, Yumurta, Yoğurt
Kek|Un, Yumurta, Süt
Kurabiye|Un, Tereyağı
Kabak tatlısı|Kabak, Ceviz
Mantarlı makarna|Makarna, Mantar, Süt
Mantar sote|Mantar, Soğan
Lahmacun|Un, Kıyma, Domates, Biber
Kıymalı pide|Un, Kıyma, Yumurta
Kaşarlı pide|Un, Kaşar
Ev pizzası|Un, Kaşar, Sucuk
Ciğer sote|Ciğer, Soğan
Erişte|Un, Yumurta
Tavuklu börek|Yufka, Tavuk göğsü, Süt
Yoğurtlu semizotu|Semizotu, Yoğurt
Bamya yemeği|Bamya, Domates, Soğan
Ayvalı et|Et, Ayva
Mücver|Kabak, Yumurta, Un
Çılbır|Yumurta, Yoğurt
Kıymalı yumurta|Kıyma, Yumurta
Domates salatası|Domates, Soğan, Maydanoz
`;

export const RECIPES = RAW.trim().split('\n').map((l) => {
  const [title, ing] = l.split('|');
  return { title: title.trim(), ing: ing.split(',').map((s) => s.trim()).filter(Boolean) };
});
