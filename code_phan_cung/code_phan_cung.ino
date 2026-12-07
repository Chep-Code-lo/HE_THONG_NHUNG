#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <time.h>
#include <mbedtls/md.h>
#include <Wire.h>
#include <SPI.h>
#include <string.h>
#include <math.h>
#include <Adafruit_INA219.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>

#define WIFI_SSID "IPHONE"
#define WIFI_PASSWORD "1234567890"
#define MQTT_HOST "47.129.153.36"
#define MQTT_USER "guardian_app"
#define MQTT_PASSWORD "anCf3Xj00hCcMUlXPtwDh5rw"
#define DEVICE_ID "dev_8842"
#define HMAC_SECRET "super-secret-iot-hmac-key-2026"
#define INA_SDA 14
#define INA_SCL 21
#define TFT_SCLK 4
#define TFT_MOSI 5
#define TFT_RST  6
#define TFT_DC   7
#define TFT_CS   15
#define RELAY_PIN   12
#define BUZZER_PIN  13
#define WARNING_LED 42
#define NORMAL_LED  40
#define BUTTON_PIN  2
#define RELAY_ON HIGH
#define RELAY_OFF LOW

const float DEFAULT_MIN_VOLTAGE = 4.50f; 
const float DEFAULT_MAX_VOLTAGE = 5.50f; 
const float DEFAULT_MAX_CURRENT = 0.050f; 
const float DEFAULT_MAX_POWER = 0.250f; 
const float NEAR_THRESHOLD_RATIO = 0.75f;  
const uint32_t SETTINGS_VERSION = 2;
float MIN_VOLTAGE = DEFAULT_MIN_VOLTAGE;
float MAX_VOLTAGE = DEFAULT_MAX_VOLTAGE;
float MAX_CURRENT = DEFAULT_MAX_CURRENT;
float MAX_POWER = DEFAULT_MAX_POWER;
const unsigned long ALARM_DURATION_MS = 3000;
const unsigned long SENSOR_INTERVAL_MS = 50;
const unsigned long BUTTON_DEBOUNCE_MS = 40;
const bool BUZZER_IS_ACTIVE = true;      
const bool BUZZER_ACTIVE_HIGH = true;    
const uint16_t BUZZER_FREQ_HZ = 2200;    
const unsigned long BUZZER_BOOT_TEST_MS = 500;

const float TFT_VOLTAGE_DELTA = 0.005f;   
const float TFT_CURRENT_DELTA = 0.0005f;  
const float TFT_POWER_DELTA = 0.002f;     
Adafruit_INA219 ina219(0x40);
SPIClass tftSPI(HSPI);
Adafruit_ST7735 tft(&tftSPI, TFT_CS, TFT_DC, TFT_RST);
float voltage = 0;
float currentA = 0;
float powerW = 0;
float requestedCurrentA = 0;
float requestedPowerW = 0;
bool sensorReady = false;
char statusText[20] = "KHOI DONG";
char protectionText[20] = "KHOI DONG";

enum SystemState {
  STATE_NORMAL,
  STATE_TRIPPED
};

enum ControlSource {
  SOURCE_BOOT,
  SOURCE_BUTTON,
  SOURCE_WEB
};

SystemState systemState = STATE_NORMAL;
ControlSource lastControlSource = SOURCE_BOOT;
ControlSource pendingSource = SOURCE_BOOT;
unsigned long lastSensorMs = 0;
unsigned long lastScreenMs = 0;
unsigned long lastSerialMs = 0;
unsigned long tripStartedMs = 0;
unsigned long buttonChangedMs = 0;
bool alarmActive = false;
bool enableRequested = false;
bool relayActuallyOn = false;
bool buzzerActuallyOn = false;
bool commandPending = false;
bool serialStatusRequested = false;
bool pendingEnable = false;
int buttonRaw = HIGH;
int buttonStable = HIGH;
Preferences prefs;
uint32_t tripDelayMs = 200;
uint32_t faultSinceMs = 0;
bool faultTiming = false;
uint64_t lastNonce = 0;
double energyKwh = 0;
float energyPreviousPower = 0;
uint32_t energyTime = 0;
uint32_t lastEnergySave = 0;
bool energyStarted = false;

struct Incoming {
  char payload[768];
};

struct Outgoing {
  char suffix[24];
  char payload[768];
  bool retain;
};

QueueHandle_t incomingQueue;
QueueHandle_t outgoingQueue;
WiFiClient socketClient;
PubSubClient mqtt(socketClient);
volatile bool networkOnline = false;

void sendMessage(
  const char *suffix,
  const JsonDocument &doc,
  bool retain = false
) {
  if (!outgoingQueue || !networkOnline) return;
  Outgoing m{};
  strlcpy(m.suffix, suffix, sizeof(m.suffix));
  serializeJson(doc, m.payload, sizeof(m.payload));
  m.retain = retain;
  xQueueSend(outgoingQueue, &m, 0);
}

void networkTask(void *) {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqtt.setServer(MQTT_HOST, 1883);
  mqtt.setBufferSize(1536);
  mqtt.setSocketTimeout(5);
  socketClient.setConnectionTimeout(5000);
  mqtt.setCallback([](
    char *topic,
    uint8_t *bytes,
    unsigned int length
  ) {
    if (length >= sizeof(Incoming::payload)) return;
    Incoming m{};
    memcpy(m.payload, bytes, length);
    xQueueSend(incomingQueue, &m, 0);
  });
  const String base = String("dev/") + DEVICE_ID + "/";
  uint32_t retry = 0;
  uint32_t wifiRetry = 0;
  uint32_t configRetry = 0;
  uint32_t ntpRetry = 0;
  for (;;) {
    if (
      WiFi.status() == WL_CONNECTED &&
      time(nullptr) < 1700000000 &&
      (!ntpRetry || millis() - ntpRetry > 15000)
    ) {
      ntpRetry = millis();
      configTime(0, 0, "pool.ntp.org", "time.google.com");
      Serial.println("[NTP] Waiting for clock synchronization");
    }
    networkOnline =
      WiFi.status() == WL_CONNECTED && mqtt.connected();
    if (WiFi.status() != WL_CONNECTED) {
      if (millis() - wifiRetry > 15000) {
        wifiRetry = millis();
        WiFi.reconnect();
      }
    } else if (!mqtt.connected()) {
      if (millis() - retry > 3000) {
        retry = millis();
        String id = String("esp32-") + DEVICE_ID;
        if (mqtt.connect(
          id.c_str(),
          MQTT_USER,
          MQTT_PASSWORD,
          (base + "status").c_str(),
          1,
          true,
          "{\"status\":\"offline\"}"
        )) {
          xQueueReset(outgoingQueue);
          if (!mqtt.subscribe((base + "cmd").c_str(), 1)) {
            Serial.println("[MQTT] Command subscription failed");
            mqtt.disconnect();
            continue;
          }
          Serial.println("[MQTT] Connected");
          mqtt.publish(
            (base + "status").c_str(),
            "{\"status\":\"online\"}",
            true
          );
          configRetry = 0;
        } else {
          Serial.printf(
            "[MQTT] Connection failed: %d\n",
            mqtt.state()
          );
        }
      }
    } else {
      mqtt.loop();
      if (time(nullptr) > 1700000000 && !configRetry) {
        if (mqtt.publish(
          (base + "config/request").c_str(),
          "{}"
        )) {
          configRetry = millis();
        }
      }
      Outgoing m;
      if (xQueueReceive(outgoingQueue, &m, 0) == pdTRUE) {
        mqtt.publish(
          (base + m.suffix).c_str(),
          m.payload,
          m.retain
        );
      }
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

double oldEnergyKwh = -1;
float oldVoltage = -999;
float oldCurrent = -999;
float oldPower = -999;
int oldRelay = -1;
char oldStatus[20] = "";
uint8_t uiScale = 1;
int16_t valueX = 50;
int16_t statusX = 30;
int16_t statusY = 112;

void drawTFTLayout() {
  tft.setRotation(1);
  uiScale =
    (tft.width() >= 300 && tft.height() >= 220) ? 2 : 1;
  valueX = 50 * uiScale;
  statusX = 30 * uiScale;
  statusY = tft.height() - 16 * uiScale;
  tft.fillScreen(ST77XX_BLACK);
  tft.setTextWrap(false);
  tft.setTextSize(uiScale);
  tft.fillRect(
    0, 0, tft.width(), 18 * uiScale, ST77XX_BLUE
  );
  tft.setTextColor(ST77XX_WHITE, ST77XX_BLUE);
  tft.setCursor(
    (tft.width() - 8 * 6 * uiScale) / 2,
    5 * uiScale
  );
  tft.print("DO NGUON");
  tft.drawRoundRect(
    4 * uiScale,
    22 * uiScale,
    tft.width() - 8 * uiScale,
    74 * uiScale,
    4 * uiScale,
    ST77XX_CYAN
  );
  tft.setTextColor(ST77XX_CYAN, ST77XX_BLACK);
  const char *labels[] = {
    "U:", "I:", "P:", "E:", "RELAY:"
  };
  for (int i = 0; i < 5; i++) {
    tft.setCursor(8 * uiScale, (28 + 14 * i) * uiScale);
    tft.print(labels[i]);
  }
  tft.setTextColor(ST77XX_WHITE, ST77XX_BLACK);
  tft.setCursor(8 * uiScale, statusY);
  tft.print("TT:");
  oldVoltage = oldCurrent = oldPower = -999;
  oldRelay = -1;
  oldEnergyKwh = -1;
  strcpy(oldStatus, "");
}

uint16_t getStatusColor() {
  if (!enableRequested) return ST77XX_WHITE;
  if (strcmp(statusText, "BINH THUONG") == 0) {
    return ST77XX_GREEN;
  }
  if (strcmp(statusText, "GAN NGUONG") == 0) {
    return ST77XX_YELLOW;
  }
  return ST77XX_RED;
}

void printFixedField(
  int16_t x,
  int16_t y,
  uint16_t color,
  const char *text
) {
  int chars =
    (tft.width() - 8 * uiScale - x) / (6 * uiScale);
  if (chars < 1) return;
  if (chars > 31) chars = 31;
  char field[32];
  memset(field, ' ', chars);
  const int len = strlen(text);
  memcpy(field, text, len < chars ? len : chars);
  field[chars] = '\0';
  tft.setTextSize(uiScale);
  tft.setTextColor(color, ST77XX_BLACK);
  tft.setCursor(x, y);
  tft.print(field);
}

void updateTFTOnlyWhenChanged() {
  char buf[32];
  if (fabs(voltage - oldVoltage) >= TFT_VOLTAGE_DELTA) {
    snprintf(buf, sizeof(buf), "%.2f V", voltage);
    printFixedField(
      valueX, 28 * uiScale, ST77XX_GREEN, buf
    );
    oldVoltage = voltage;
  }
  if (fabs(currentA - oldCurrent) >= TFT_CURRENT_DELTA) {
    snprintf(buf, sizeof(buf), "%.1f mA", currentA * 1000.0f);
    printFixedField(
      valueX, 42 * uiScale, ST77XX_GREEN, buf
    );
    oldCurrent = currentA;
  }
  if (fabs(powerW - oldPower) >= TFT_POWER_DELTA) {
    snprintf(buf, sizeof(buf), "%.1f mW", powerW * 1000.0f);
    printFixedField(
      valueX, 56 * uiScale, ST77XX_GREEN, buf
    );
    oldPower = powerW;
  }
  if (
    oldEnergyKwh < 0 ||
    fabs(energyKwh - oldEnergyKwh) >= 0.000001
  ) {
    snprintf(
      buf, sizeof(buf), "%.3f Wh", energyKwh * 1000.0
    );
    printFixedField(
      valueX, 70 * uiScale, ST77XX_WHITE, buf
    );
    oldEnergyKwh = energyKwh;
  }
  const int relayNow = digitalRead(RELAY_PIN);
  if (relayNow != oldRelay) {
    printFixedField(
      valueX,
      84 * uiScale,
      relayNow == RELAY_ON ? ST77XX_GREEN : ST77XX_RED,
      relayNow == RELAY_ON ? "ON" : "OFF"
    );
    oldRelay = relayNow;
  }
  if (strcmp(statusText, oldStatus) != 0) {
    printFixedField(
      statusX, statusY, getStatusColor(), statusText
    );
    strncpy(oldStatus, statusText, sizeof(oldStatus) - 1);
    oldStatus[sizeof(oldStatus) - 1] = '\0';
  }
}

void measureSystem() {
  Wire.beginTransmission(0x40);
  if (Wire.endTransmission() != 0) {
    voltage = 0;
    requestedCurrentA = 0;
    requestedPowerW = 0;
    sensorReady = false;
    strcpy(protectionText, "LOI CAM BIEN");
    systemState = STATE_TRIPPED;
    return;
  }
  voltage =
    ina219.getBusVoltage_V() +
    ina219.getShuntVoltage_mV() / 1000.0f;
  requestedCurrentA =
    fabsf(ina219.getCurrent_mA() / 1000.0f);
  requestedPowerW = voltage * requestedCurrentA;
  if (
    !isfinite(voltage) ||
    !isfinite(requestedCurrentA) ||
    !isfinite(requestedPowerW)
  ) {
    voltage = 0;
    requestedCurrentA = 0;
    requestedPowerW = 0;
    sensorReady = false;
    strcpy(protectionText, "LOI CAM BIEN");
    systemState = STATE_TRIPPED;
  }
}

bool hasTripFault() {
  return voltage > MAX_VOLTAGE ||
         requestedCurrentA > MAX_CURRENT ||
         requestedPowerW > MAX_POWER;
}

bool hasUnderVoltageWarning() {
  return enableRequested &&
         sensorReady &&
         systemState == STATE_NORMAL &&
         voltage < MIN_VOLTAGE;
}

void evaluateStatus() {
  if (voltage < MIN_VOLTAGE) {
    strcpy(protectionText, "SUT AP");
  } else if (voltage > MAX_VOLTAGE) {
    strcpy(protectionText, "QUA AP");
  } else if (
    requestedCurrentA > MAX_CURRENT ||
    requestedPowerW > MAX_POWER
  ) {
    strcpy(protectionText, "QUA TAI");
  } else if (
    requestedCurrentA >= MAX_CURRENT * NEAR_THRESHOLD_RATIO ||
       requestedPowerW >= MAX_POWER * NEAR_THRESHOLD_RATIO
  ) {
    strcpy(protectionText, "GAN NGUONG");
  } else {
    strcpy(protectionText, "BINH THUONG");
  }
}

void buzzerOn() {
  if (BUZZER_IS_ACTIVE) {
    digitalWrite(BUZZER_PIN, BUZZER_ACTIVE_HIGH ? HIGH : LOW);
  } else {
    tone(BUZZER_PIN, BUZZER_FREQ_HZ);
  }
}

void buzzerOff() {
  if (BUZZER_IS_ACTIVE) {
    digitalWrite(BUZZER_PIN, BUZZER_ACTIVE_HIGH ? LOW : HIGH);
  } else {
    noTone(BUZZER_PIN);
  }
}

void testBuzzer() {
  Serial.println("[BUZZER TEST] ON");
  buzzerOn();
  delay(BUZZER_BOOT_TEST_MS);
  buzzerOff();
  Serial.println("[BUZZER TEST] OFF");
}

void startFaultAlarm() {
  if (!enableRequested) return;
  tripStartedMs = millis();
  alarmActive = true;
  Serial.println("[ALARM] BAT CANH BAO");
}

void tripProtection() {
  if (systemState == STATE_TRIPPED) return;
  systemState = STATE_TRIPPED;
  startFaultAlarm();
  Serial.print(">>> BAO VE: ");
  Serial.println(protectionText);
}

void protectionLoop(bool force = false) {
  if (!sensorReady) return;
  if (
    !force &&
    millis() - lastSensorMs < SENSOR_INTERVAL_MS
  ) {
    return;
  }
  lastSensorMs = millis();
  measureSystem();
  if (!sensorReady) return;
  if (systemState == STATE_NORMAL) {
    evaluateStatus();

    if (hasTripFault()) {
      if (!faultTiming) {
        faultTiming = true;
        faultSinceMs = millis();
      }

      if (
        !relayActuallyOn ||
        millis() - faultSinceMs >= tripDelayMs
      ) {
        tripProtection();
      }
    } else {
      // SUT AP chi canh bao, khong ngat relay.
      faultTiming = false;
    }
  }
}

void refreshStatusText() {
  if (!enableRequested) {
    strcpy(
      statusText,
      lastControlSource == SOURCE_WEB
        ? "TAT TU XA"
        : "TAT BANG NUT"
    );
  } else {
    strncpy(
      statusText,
      protectionText,
      sizeof(statusText) - 1
    );
    statusText[sizeof(statusText) - 1] = '\0';
  }
}

void applyOutputs() {
  // Chi QUA AP / QUA DONG / QUA CONG SUAT moi dua he thong vao STATE_TRIPPED.
  // SUT AP van giu STATE_NORMAL nen relay van ON.
  relayActuallyOn =
    enableRequested &&
    sensorReady &&
    systemState == STATE_NORMAL;

  digitalWrite(
    RELAY_PIN,
    relayActuallyOn ? RELAY_ON : RELAY_OFF
  );

  const bool underVoltageWarning = hasUnderVoltageWarning();

  digitalWrite(
    NORMAL_LED,
    relayActuallyOn && !underVoltageWarning ? HIGH : LOW
  );

  if (
    !enableRequested ||
    (
      systemState == STATE_TRIPPED &&
      alarmActive &&
      millis() - tripStartedMs >= ALARM_DURATION_MS
    )
  ) {
    alarmActive = false;
  }

  const bool tripAlarm =
    enableRequested &&
    systemState == STATE_TRIPPED &&
    alarmActive;

  const bool shouldWarn = underVoltageWarning || tripAlarm;

  digitalWrite(WARNING_LED, shouldWarn ? HIGH : LOW);

  if (shouldWarn != buzzerActuallyOn) {
    if (shouldWarn) {
      Serial.println(
        underVoltageWarning
          ? "[BUZZER] ON - SUT AP"
          : "[BUZZER] ON - TRIP"
      );
      buzzerOn();
    } else {
      Serial.println("[BUZZER] OFF");
      buzzerOff();
    }
    buzzerActuallyOn = shouldWarn;
  }

  currentA = requestedCurrentA;
  powerW = requestedPowerW;
  refreshStatusText();
}

void queuePowerCommand(
  bool enabled,
  ControlSource source
) {
  pendingEnable = enabled;
  pendingSource = source;
  commandPending = true;
}

void setRemotePower(bool enabled) {
  queuePowerCommand(enabled, SOURCE_WEB);
}

bool isPowerRequested() {
  return enableRequested;
}

bool isRelayActuallyOn() {
  return relayActuallyOn;
}

void processPowerCommand() {
  if (!commandPending) return;
  commandPending = false;
  const bool wasEnabled = enableRequested;
  enableRequested = pendingEnable;
  lastControlSource = pendingSource;
  if (!enableRequested) alarmActive = false;
  if (enableRequested && !wasEnabled && sensorReady) {
    measureSystem();
    if (sensorReady && !hasTripFault()) {
      systemState = STATE_NORMAL;
      faultTiming = false;
    }
  }
  protectionLoop(true);
  if (
    !wasEnabled &&
    enableRequested &&
    systemState == STATE_TRIPPED &&
    !alarmActive
  ) {
    startFaultAlarm();
  }
  applyOutputs();
  Serial.print(
    lastControlSource == SOURCE_WEB
      ? "[REMOTE] "
      : "[BUTTON] "
  );
  Serial.println(
    enableRequested ? "YEU CAU BAT" : "YEU CAU TAT"
  );
}

void serviceButton() {
  const int sample = digitalRead(BUTTON_PIN);
  if (sample != buttonRaw) {
    buttonRaw = sample;
    buttonChangedMs = millis();
  }
  if (
    millis() - buttonChangedMs < BUTTON_DEBOUNCE_MS ||
    buttonStable == buttonRaw
  ) {
    return;
  }
  buttonStable = buttonRaw;
  if (buttonStable == LOW) {
    const bool currentIntent =
      commandPending ? pendingEnable : enableRequested;
    queuePowerCommand(!currentIntent, SOURCE_BUTTON);
  }
}

void printDebug() {
  Serial.println("----------------------------");
  Serial.print("Yeu cau nguoi dung: ");
  Serial.println(isPowerRequested() ? "ON" : "OFF");
  Serial.print("Relay THUC TE: ");
  Serial.println(isRelayActuallyOn() ? "ON" : "OFF");
  Serial.print("U (V): ");
  Serial.println(voltage, 2);
  Serial.print("I (mA): ");
  Serial.println(currentA * 1000.0f, 1);
  Serial.print("P (mW): ");
  Serial.println(powerW * 1000.0f, 1);
  Serial.print("E (kWh): ");
  Serial.println(energyKwh, 6);
  Serial.print("TFT: ");
  Serial.println(statusText);
  Serial.print("Bao ve: ");
  Serial.println(protectionText);
  Serial.printf("Nguong V: %.2f - %.2f V | Imax: %.2f mA | Pmax: %.2f mW\n",
                MIN_VOLTAGE, MAX_VOLTAGE, MAX_CURRENT * 1000.0f, MAX_POWER * 1000.0f);
}

void serviceSerialCommands() {
  while (Serial.available() > 0) {
    const char command = (char)Serial.read();
    if (command == '0') {
      setRemotePower(false);
    } else if (command == '1') {
      setRemotePower(true);
    } else if (command == 's' || command == 'S') {
      serialStatusRequested = true;
    } else if (command == 'b' || command == 'B') {
      testBuzzer();
    }
  }
}

const char *verifyCommand(JsonDocument &d) {
  if (
    !d["cmd"].is<const char *>() ||
    !d["state"].is<const char *>() ||
    !d["device_id"].is<const char *>() ||
    !d["nonce"].is<uint64_t>() ||
    !d["ts"].is<uint64_t>() ||
    !d["sig"].is<const char *>()
  ) {
    return "ERROR_SIGNATURE";
  }
  if (strcmp(d["device_id"], DEVICE_ID) != 0) {
    return "ERROR_SIGNATURE";
  }
  uint64_t nonce = d["nonce"];
  uint64_t ts = d["ts"];
  int64_t now = time(nullptr);
  if (
    nonce > 9007199254740991ULL ||
    ts > 9007199254740991ULL
  ) {
    return "ERROR_SIGNATURE";
  }
  char numbers[64];
  snprintf(
    numbers,
    sizeof(numbers),
    ":%llu:%llu",
    (unsigned long long)nonce,
    (unsigned long long)ts
  );
  String canonical =
    String(d["cmd"].as<const char *>()) + ":" +
    d["state"].as<const char *>() + ":" +
    DEVICE_ID + numbers;
  unsigned char hash[32];
  if (mbedtls_md_hmac(
    mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),
    (const unsigned char *)HMAC_SECRET,
    strlen(HMAC_SECRET),
    (const unsigned char *)canonical.c_str(),
    canonical.length(),
    hash
  ) != 0) {
    return "ERROR_SIGNATURE";
  }
  const char *sig = d["sig"];
  if (strlen(sig) != 64) return "ERROR_SIGNATURE";
  const char *hex = "0123456789abcdef";
  unsigned diff = 0;
  for (int i = 0; i < 32; i++) {
    diff |= sig[i * 2] ^ hex[hash[i] >> 4];
    diff |= sig[i * 2 + 1] ^ hex[hash[i] & 15];
  }
  if (diff) return "ERROR_SIGNATURE";
  if (now < 1700000000) return "ERROR_TIME_NOT_SYNCED";
  if (llabs(now - (int64_t)ts) > 30) return "ERROR_EXPIRED";
  if (nonce <= lastNonce) return "ERROR_REPLAY";
  return nullptr;
}

void serviceNetworkCommands() {
  Incoming m;
  if (xQueueReceive(incomingQueue, &m, 0) != pdTRUE) {
    return;
  }
  JsonDocument d;
  if (deserializeJson(d, m.payload)) {
    Serial.println("[CMD] Invalid JSON");
    return;
  }
  const char *error = verifyCommand(d);
  if (error) {
    Serial.printf("[CMD] Rejected: %s\n", error);
    if (strcmp(error, "ERROR_SIGNATURE") != 0) {
      JsonDocument ack;
      ack["cmd"] = d["cmd"];
      ack["nonce"] = d["nonce"];
      ack["status"] = error;
      sendMessage("cmd/ack", ack);
    }
    return;
  }
  const char *cmd = d["cmd"];
  const char *state = d["state"];
  const char *result = "ERROR_COMMAND";
  if (
    !strcmp(cmd, "relay.set") &&
    (!strcmp(state, "on") || !strcmp(state, "off"))
  ) {
    if (
      !strcmp(state, "on") &&
      systemState == STATE_TRIPPED
    ) {
      enableRequested = false;
    }
    setRemotePower(!strcmp(state, "on"));
    processPowerCommand();
    result =
      enableRequested && !relayActuallyOn
        ? "BLOCKED_PROTECTION"
        : "OK";
  } else if (!strcmp(cmd, "thresholds.set")) {
    JsonDocument c;
    if (
      !deserializeJson(c, state) &&
      c["over_current_a"].is<float>() &&
      c["over_power_w"].is<float>() &&
      c["trip_delay_ms"].is<uint32_t>() &&
      (c.size() == 3 || c.size() == 5)
    ) {
      float i = c["over_current_a"];
      float p = c["over_power_w"];
      float minV = c["under_voltage_v"] | MIN_VOLTAGE;
      float maxV = c["over_voltage_v"] | MAX_VOLTAGE;
      uint32_t delayMs = c["trip_delay_ms"];

      const bool voltageFieldsValid =
        c.size() == 3 ||
        (
          c["under_voltage_v"].is<float>() &&
          c["over_voltage_v"].is<float>()
        );

      if (
        voltageFieldsValid &&
        isfinite(i) &&
        isfinite(p) &&
        isfinite(minV) &&
        isfinite(maxV) &&
        i >= 0.00001f &&
        i <= 3.2f &&
        p >= 0.00001f &&
        p <= 83.2f &&
        minV >= 0.01f &&
        maxV <= 16.0f &&
        minV < maxV &&
        delayMs <= 5000
      ) {
        String config = state;
        if (prefs.putString("config", config) > 0) {
          MIN_VOLTAGE = minV;
          MAX_VOLTAGE = maxV;
          MAX_CURRENT = i;
          MAX_POWER = p;
          tripDelayMs = delayMs;
          protectionLoop(true);
          applyOutputs();
          result = "OK";
        } else {
          result = "ERROR_STORAGE";
        }
      } else {
        result = "ERROR_RANGE";
      }
    } else {
      result = "ERROR_CONFIG";
    }
  }
  lastNonce = d["nonce"].as<uint64_t>();
  prefs.putULong64("nonce", lastNonce);
  JsonDocument ack;
  ack["cmd"] = cmd;
  ack["nonce"] = lastNonce;
  ack["status"] = result;
  sendMessage("cmd/ack", ack);
  JsonDocument st;
  st["relay"] = relayActuallyOn ? "on" : "off";
  sendMessage("state", st, true);
}

void updateEnergy() {
  const uint32_t now = millis();
  if (energyStarted) {
    energyKwh +=
      (double)energyPreviousPower *
      (uint32_t)(now - energyTime) /
      3600000000.0;
  }
  energyTime = now;
  energyStarted = true;
  energyPreviousPower =
    isfinite(powerW) ? fmaxf(powerW, 0) : 0;
  if (now - lastEnergySave >= 300000) {
    lastEnergySave = now;
    if (
      prefs.putDouble("energy", energyKwh) != sizeof(double)
    ) {
      Serial.println("[ENERGY] Checkpoint failed");
    }
  }
}

void publishTelemetry() {
  JsonDocument d;
  const time_t now = time(nullptr);
  if (now > 1700000000) {
    d["ts"] = (uint64_t)now;
  }
  d["v"] = voltage;
  d["i"] = currentA;
  d["p"] = powerW;
  d["e"] = energyKwh;
  d["rssi"] = WiFi.RSSI();
  d["relay"] = relayActuallyOn ? "on" : "off";
  d["mode"] = "sensor";
  d["sensor_ok"] = sensorReady;
  d["status_text"] = statusText;
  sendMessage("telemetry", d);
  static bool previousTrip = false;
  static bool previousUnderVoltage = false;

  const bool tripped = systemState == STATE_TRIPPED;
  const bool underVoltage = hasUnderVoltageWarning();

  if (tripped && !previousTrip) {
    JsonDocument e;
    e["type"] = "PROTECTION_TRIP";
    e["severity"] = "CRITICAL";
    e["message"] = protectionText;
    sendMessage("event", e);
  }

  if (underVoltage && !previousUnderVoltage) {
    JsonDocument e;
    e["type"] = "UNDERVOLTAGE_WARNING";
    e["severity"] = "WARNING";
    e["message"] = "SUT AP";
    e["voltage_v"] = voltage;
    e["threshold_v"] = MIN_VOLTAGE;
    sendMessage("event", e);
  }

  if (!underVoltage && previousUnderVoltage) {
    JsonDocument e;
    e["type"] = "UNDERVOLTAGE_RECOVERED";
    e["severity"] = "INFO";
    e["message"] = "DIEN AP DA PHUC HOI";
    e["voltage_v"] = voltage;
    sendMessage("event", e);
  }

  previousTrip = tripped;
  previousUnderVoltage = underVoltage;
}

void setup() {
  Serial.begin(115200);
  prefs.begin("guardian", false);
  // Xoa nguong cu 1 lan khi nap ban code low-current nay.
  // Khong xoa energy va nonce.
  if (prefs.getUInt("settings_version", 0) != SETTINGS_VERSION) {
    prefs.remove("config");
    prefs.remove("imax");
    prefs.remove("pmax");
    prefs.putUInt("settings_version", SETTINGS_VERSION);
  }
  MAX_CURRENT = prefs.getFloat("imax", DEFAULT_MAX_CURRENT);
  MAX_POWER = prefs.getFloat("pmax", DEFAULT_MAX_POWER);
  tripDelayMs = prefs.getUInt("delay", 200);
  JsonDocument stored;
  if (!deserializeJson(
    stored,
    prefs.getString("config", "{}")
  )) {
    MIN_VOLTAGE = stored["under_voltage_v"] | MIN_VOLTAGE;
    MAX_VOLTAGE = stored["over_voltage_v"] | MAX_VOLTAGE;
    MAX_CURRENT = stored["over_current_a"] | MAX_CURRENT;
    MAX_POWER = stored["over_power_w"] | MAX_POWER;
    tripDelayMs = stored["trip_delay_ms"] | tripDelayMs;
  }
  lastNonce = prefs.getULong64("nonce", 0);
  energyKwh = prefs.getDouble("energy", 0);
  if (!isfinite(energyKwh) || energyKwh < 0) {
    energyKwh = 0;
  }
  incomingQueue = xQueueCreate(8, sizeof(Incoming));
  outgoingQueue = xQueueCreate(12, sizeof(Outgoing));
  digitalWrite(RELAY_PIN, RELAY_OFF);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  buzzerOff();
  pinMode(WARNING_LED, OUTPUT);
  pinMode(NORMAL_LED, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  buttonRaw = buttonStable = digitalRead(BUTTON_PIN);
  buttonChangedMs = millis();
  testBuzzer();
  applyOutputs();
  tftSPI.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  tft.initR(INITR_BLACKTAB);
  drawTFTLayout();
  Wire.begin(INA_SDA, INA_SCL);
  Wire.setTimeOut(20);
  sensorReady = ina219.begin();
  if (sensorReady) {
    ina219.setCalibration_16V_400mA();
    protectionLoop(true);
  } else {
    strcpy(protectionText, "LOI CAM BIEN");
    tripProtection();
  }
  applyOutputs();
  updateTFTOnlyWhenChanged();
  xTaskCreate(
    networkTask,
    "network",
    8192,
    nullptr,
    1,
    nullptr
  );
  Serial.println(
    "GUARDIAN READY | SUT AP=WARNING, QUA AP/QUA TAI=TRIP | 0=OFF, 1=ON, s=STATUS, b=BUZZER TEST"
  );
}

void loop() {
  serviceNetworkCommands();
  serviceButton();
  serviceSerialCommands();
  processPowerCommand();
  protectionLoop();
  applyOutputs();
  if (serialStatusRequested) {
    serialStatusRequested = false;
    printDebug();
  }
  if (millis() - lastScreenMs >= 200) {
    lastScreenMs = millis();
    updateTFTOnlyWhenChanged();
  }
  updateEnergy();
  if (millis() - lastSerialMs >= 1000) {
    lastSerialMs = millis();
    printDebug();
    publishTelemetry();
  }
  delay(5);
}
