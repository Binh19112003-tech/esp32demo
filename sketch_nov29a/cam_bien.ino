// Cảm biến nhiệt độ / độ ẩm (đổi sang SHT31 thì chỉ sửa file này)

// ---------------- Đo ----------------
bool docCamBien() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (isnan(t) || isnan(h)) { nhietDo = doAm = NAN; return false; }
  nhietDo = t; doAm = h;
  return true;
}
