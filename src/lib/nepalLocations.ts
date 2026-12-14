export interface NepalLocationEntry {
  id: string;
  name: string;
  type: 'Municipality' | 'Chowk' | 'Road' | 'Street' | 'Highway';
  province: string;
  district: string;
  lat: number;
  lng: number;
}

export const NEPAL_LOCATIONS: NepalLocationEntry[] = [
  // Bagmati Province — Kathmandu, Lalitpur, Bhaktapur, Chitwan, Kavre, Makwanpur
  { id: 'ktm-thamel', name: 'Thamel Marg, Kathmandu Metropolitan', type: 'Street', province: 'Bagmati', district: 'Kathmandu', lat: 27.7154, lng: 85.3123 },
  { id: 'ktm-newroad', name: 'New Road Gate, Juddha Sadak, Kathmandu', type: 'Road', province: 'Bagmati', district: 'Kathmandu', lat: 27.7033, lng: 85.3119 },
  { id: 'ktm-kalanki', name: 'Kalanki Chowk, Ring Road, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.6939, lng: 85.2818 },
  { id: 'ktm-koteshwor', name: 'Koteshwor Chowk, Araniko Highway, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.6791, lng: 85.3496 },
  { id: 'ktm-tia', name: 'Tribhuvan International Airport, Ring Road, Kathmandu', type: 'Road', province: 'Bagmati', district: 'Kathmandu', lat: 27.6981, lng: 85.3592 },
  { id: 'ktm-baneshwor', name: 'New Baneshwor Chowk, Madan Bhandari Path', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.6915, lng: 85.3420 },
  { id: 'ktm-maharajgunj', name: 'Maharajgunj Chowk, Chakrapath, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.7366, lng: 85.3304 },
  { id: 'ktm-chabahil', name: 'Chabahil Chowk, Boudha Road, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.7176, lng: 85.3484 },
  { id: 'ktm-boudha', name: 'Boudhanath Stupa Road, Kathmandu', type: 'Road', province: 'Bagmati', district: 'Kathmandu', lat: 27.7215, lng: 85.3620 },
  { id: 'ktm-gongabu', name: 'Gongabu Bus Park, Samakhusi, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.7351, lng: 85.3085 },
  { id: 'ktm-balaju', name: 'Balaju Bypass Chowk, Kathmandu', type: 'Chowk', province: 'Bagmati', district: 'Kathmandu', lat: 27.7289, lng: 85.3016 },
  { id: 'ktm-durbarmarg', name: 'Durbar Marg, Kathmandu', type: 'Street', province: 'Bagmati', district: 'Kathmandu', lat: 27.7118, lng: 85.3177 },
  { id: 'ltp-patan', name: 'Patan Durbar Square, Mangal Bazar, Lalitpur', type: 'Street', province: 'Bagmati', district: 'Lalitpur', lat: 27.6727, lng: 85.3253 },
  { id: 'ltp-jawalakhel', name: 'Jawalakhel Chowk, Lalitpur Metropolitan', type: 'Chowk', province: 'Bagmati', district: 'Lalitpur', lat: 27.6736, lng: 85.3132 },
  { id: 'ltp-satdobato', name: 'Satdobato Chowk, Ring Road, Lalitpur', type: 'Chowk', province: 'Bagmati', district: 'Lalitpur', lat: 27.6552, lng: 85.3248 },
  { id: 'ltp-pulchowk', name: 'Pulchowk, Harihar Bhawan Road, Lalitpur', type: 'Road', province: 'Bagmati', district: 'Lalitpur', lat: 27.6788, lng: 85.3168 },
  { id: 'bkt-suryabinayak', name: 'Suryabinayak Chowk, Bhaktapur Municipality', type: 'Chowk', province: 'Bagmati', district: 'Bhaktapur', lat: 27.6669, lng: 85.4241 },
  { id: 'bkt-thimi', name: 'Madhyapur Thimi, Shankhadhar Chowk', type: 'Municipality', province: 'Bagmati', district: 'Bhaktapur', lat: 27.6778, lng: 85.3887 },
  { id: 'kvr-banepa', name: 'Banepa Tindobato Chowk, Banepa Municipality', type: 'Municipality', province: 'Bagmati', district: 'Kavrepalanchok', lat: 27.6327, lng: 85.5249 },
  { id: 'kvr-dhulikhel', name: 'Dhulikhel Chowk, BP Highway Junction', type: 'Municipality', province: 'Bagmati', district: 'Kavrepalanchok', lat: 27.6221, lng: 85.5428 },
  { id: 'ctw-bharatpur', name: 'Chaubiskoti Chowk, Bharatpur Metropolitan', type: 'Municipality', province: 'Bagmati', district: 'Chitwan', lat: 27.6808, lng: 84.4328 },
  { id: 'ctw-narayangadh', name: 'Pulchowk, Narayangadh, Bharatpur', type: 'Chowk', province: 'Bagmati', district: 'Chitwan', lat: 27.6998, lng: 84.4267 },
  { id: 'mkw-hetauda', name: 'Buddha Chowk, Hetauda Sub-Metropolitan', type: 'Municipality', province: 'Bagmati', district: 'Makwanpur', lat: 27.4291, lng: 85.0322 },

  // Gandaki Province — Pokhara, Tanahun, Gorkha, Baglung
  { id: 'pkr-lakeside', name: 'Lakeside Center Point, Baidam Road, Pokhara', type: 'Road', province: 'Gandaki', district: 'Kaski', lat: 28.2096, lng: 83.9597 },
  { id: 'pkr-prithvichowk', name: 'Prithvi Chowk, Pokhara Metropolitan', type: 'Chowk', province: 'Gandaki', district: 'Kaski', lat: 28.2043, lng: 83.9866 },
  { id: 'pkr-mahendrapool', name: 'Mahendrapool Chowk, New Road, Pokhara', type: 'Chowk', province: 'Gandaki', district: 'Kaski', lat: 28.2219, lng: 83.9877 },
  { id: 'pkr-airport', name: 'Pokhara International Airport Road', type: 'Road', province: 'Gandaki', district: 'Kaski', lat: 28.1872, lng: 84.0226 },
  { id: 'tnh-damauli', name: 'Damauli Bazar, Vyas Municipality', type: 'Municipality', province: 'Gandaki', district: 'Tanahun', lat: 27.9776, lng: 84.2654 },
  { id: 'grk-gorkha', name: 'Haramtari Chowk, Gorkha Municipality', type: 'Municipality', province: 'Gandaki', district: 'Gorkha', lat: 28.0024, lng: 84.6295 },
  { id: 'bgl-baglung', name: 'Traffic Chowk, Baglung Municipality', type: 'Municipality', province: 'Gandaki', district: 'Baglung', lat: 28.2672, lng: 83.6001 },

  // Koshi Province — Biratnagar, Itahari, Dharan, Birtamode, Damak, Ilam
  { id: 'brt-traffic', name: 'Traffic Chowk, Biratnagar Metropolitan', type: 'Municipality', province: 'Koshi', district: 'Morang', lat: 26.4551, lng: 87.2788 },
  { id: 'brt-jogbani', name: 'Rani Border Road, Biratnagar', type: 'Road', province: 'Koshi', district: 'Morang', lat: 26.4046, lng: 87.2747 },
  { id: 'ith-chowk', name: 'Itahari Main Chowk, Sub-Metropolitan', type: 'Chowk', province: 'Koshi', district: 'Sunsari', lat: 26.6646, lng: 87.2718 },
  { id: 'dhr-bhanuchowk', name: 'Bhanu Chowk, Dharan Sub-Metropolitan', type: 'Chowk', province: 'Koshi', district: 'Sunsari', lat: 26.8147, lng: 87.2846 },
  { id: 'jhp-birtamode', name: 'Mukti Chowk, Birtamode Municipality', type: 'Chowk', province: 'Koshi', district: 'Jhapa', lat: 26.6438, lng: 87.9896 },
  { id: 'jhp-damak', name: 'Ganatantra Chowk, Damak Municipality', type: 'Municipality', province: 'Koshi', district: 'Jhapa', lat: 26.6660, lng: 87.6947 },
  { id: 'ilm-chowk', name: 'Ilam Bazar Chowk, Ilam Municipality', type: 'Municipality', province: 'Koshi', district: 'Ilam', lat: 26.9088, lng: 87.9261 },

  // Madhesh Province — Janakpur, Birgunj, Kalaiya, Rajbiraj, Bardibas
  { id: 'jnk-ramanak', name: 'Ramananda Chowk, Janakpurdham Sub-Metropolitan', type: 'Municipality', province: 'Madhesh', district: 'Dhanusha', lat: 26.7271, lng: 85.9245 },
  { id: 'brg-ghantaghar', name: 'Ghantaghar Chowk, Birgunj Metropolitan', type: 'Chowk', province: 'Madhesh', district: 'Parsa', lat: 27.0114, lng: 84.8772 },
  { id: 'mht-bardibas', name: 'Bardibas Chowk, Mahendra Highway', type: 'Chowk', province: 'Madhesh', district: 'Mahottari', lat: 26.9937, lng: 85.8943 },
  { id: 'br-kalaiya', name: 'Bharat Chowk, Kalaiya Sub-Metropolitan', type: 'Municipality', province: 'Madhesh', district: 'Bara', lat: 27.0324, lng: 85.0044 },
  { id: 'spt-rajbiraj', name: 'Gajendra Chowk, Rajbiraj Municipality', type: 'Municipality', province: 'Madhesh', district: 'Saptari', lat: 26.5409, lng: 86.7460 },

  // Lumbini Province — Butwal, Bhairahawa, Nepalgunj, Ghorahi, Tulsipur
  { id: 'btw-traffic', name: 'Traffic Chowk, Butwal Sub-Metropolitan', type: 'Chowk', province: 'Lumbini', district: 'Rupandehi', lat: 27.7006, lng: 83.4650 },
  { id: 'btw-chauraha', name: 'Hospital Line / Rajmarg Chauraha, Butwal', type: 'Road', province: 'Lumbini', district: 'Rupandehi', lat: 27.6908, lng: 83.4628 },
  { id: 'rpn-bhairahawa', name: 'Buddha Chowk, Siddharthanagar (Bhairahawa)', type: 'Municipality', province: 'Lumbini', district: 'Rupandehi', lat: 27.5064, lng: 83.4480 },
  { id: 'rpn-lumbini', name: 'Lumbini Gate, Lumbini Sanskritik Municipality', type: 'Municipality', province: 'Lumbini', district: 'Rupandehi', lat: 27.4795, lng: 83.2757 },
  { id: 'bnk-nepalgunj', name: 'Dhamboji Chowk, Nepalgunj Sub-Metropolitan', type: 'Chowk', province: 'Lumbini', district: 'Banke', lat: 28.0500, lng: 81.6167 },
  { id: 'dng-ghorahi', name: 'Tulsipur Chowk, Ghorahi Sub-Metropolitan', type: 'Municipality', province: 'Lumbini', district: 'Dang', lat: 28.0422, lng: 82.4876 },
  { id: 'dng-tulsipur', name: 'BP Chowk, Tulsipur Sub-Metropolitan', type: 'Municipality', province: 'Lumbini', district: 'Dang', lat: 28.1310, lng: 82.2974 },

  // Karnali Province — Birendranagar (Surkhet), Jumla
  { id: 'srk-birendranagar', name: 'Mangalgadhi Chowk, Birendranagar Municipality', type: 'Municipality', province: 'Karnali', district: 'Surkhet', lat: 28.5957, lng: 81.6223 },
  { id: 'jml-khalanga', name: 'Chandannath Bazar, Jumla', type: 'Municipality', province: 'Karnali', district: 'Jumla', lat: 29.2747, lng: 82.1838 },

  // Sudurpashchim Province — Dhangadhi, Mahendranagar, Tikapur
  { id: 'dgd-chauraha', name: 'Campus Road / Chauraha, Dhangadhi Sub-Metropolitan', type: 'Municipality', province: 'Sudurpashchim', district: 'Kailali', lat: 28.6989, lng: 80.5897 },
  { id: 'kcn-mahendranagar', name: 'Madan Chowk, Bhimdatta (Mahendranagar)', type: 'Municipality', province: 'Sudurpashchim', district: 'Kanchanpur', lat: 28.9639, lng: 80.1770 },
  { id: 'kll-tikapur', name: 'Jamara Chowk, Tikapur Municipality', type: 'Municipality', province: 'Sudurpashchim', district: 'Kailali', lat: 28.5282, lng: 81.1180 },
];
