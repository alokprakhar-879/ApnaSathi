import React, { useState } from 'react';
import {
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  calculatePriceBreakdown,
  DEFAULT_BIHAR_ZONE_CONFIG,
  formatMinorCurrency,
  getEmergencyNumbersForCountry,
  getMessages,
  type ServiceType,
} from '@apno-saath/core';

type MobileRole = 'client' | 'volunteer';

export default function App() {
  const [locale, setLocale] = useState<'en' | 'hi'>('en');
  const [role, setRole] = useState<MobileRole>('client');
  const [serviceType, setServiceType] = useState<ServiceType>('hospital_accompany');
  const [volunteerOnline, setVolunteerOnline] = useState(false);

  const { t } = getMessages(locale);
  const emergency = getEmergencyNumbersForCountry('IN');
  const estimate = calculatePriceBreakdown({
    zone: DEFAULT_BIHAR_ZONE_CONFIG,
    serviceType,
    durationMinutes: DEFAULT_BIHAR_ZONE_CONFIG.rules[serviceType].includedMinutes,
  });

  return (
    <SafeAreaView style={styles.root}>
      {/* Persistent Emergency Numbers Bar (Non-emergency disclaimer, no SOS wording) */}
      <View style={styles.emergencyBanner}>
        <Text style={styles.emergencyText}>{t.emergency.disclaimer}</Text>
        <View style={styles.rowGap}>
          {emergency.numbers.slice(0, 2).map((item) => (
            <TouchableOpacity
              key={item.number}
              style={styles.emergencyButton}
              onPress={() => Linking.openURL(`tel:${item.number}`)}
            >
              <Text style={styles.emergencyButtonText}>Call {item.number}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.brand}>{t.brand.name}</Text>
            <Text style={styles.pitch}>{t.brand.pitch}</Text>
          </View>
          <TouchableOpacity
            style={styles.langBtn}
            onPress={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          >
            <Text style={styles.langBtnText}>{locale === 'en' ? 'हिन्दी' : 'English'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.roleTabs}>
          <TouchableOpacity
            style={[styles.roleTab, role === 'client' && styles.roleTabActive]}
            onPress={() => setRole('client')}
          >
            <Text style={[styles.roleTabText, role === 'client' && styles.roleTabTextActive]}>
              {t.modes.self}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleTab, role === 'volunteer' && styles.roleTabActive]}
            onPress={() => setRole('volunteer')}
          >
            <Text style={[styles.roleTabText, role === 'volunteer' && styles.roleTabTextActive]}>
              {t.modes.volunteer}
            </Text>
          </TouchableOpacity>
        </View>

        {role === 'client' ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t.modes.self}</Text>
            {(Object.keys(t.services) as ServiceType[]).map((svc) => (
              <TouchableOpacity
                key={svc}
                style={[styles.serviceBtn, serviceType === svc && styles.serviceBtnActive]}
                onPress={() => setServiceType(svc)}
              >
                <Text style={styles.serviceBtnTitle}>{t.services[svc]}</Text>
                <Text style={styles.servicePrice}>
                  {formatMinorCurrency(
                    DEFAULT_BIHAR_ZONE_CONFIG.rules[svc].baseAmountMinor,
                    'INR'
                  )}
                </Text>
              </TouchableOpacity>
            ))}

            <View style={styles.estimateBox}>
              <Text style={styles.estimateLabel}>{t.booking.estimateTitle}</Text>
              <Text style={styles.estimateValue}>
                {formatMinorCurrency(estimate.totalClientPayableMinor, estimate.currency)}
              </Text>
              <TouchableOpacity style={styles.primaryCta}>
                <Text style={styles.primaryCtaText}>{t.booking.requestButton}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t.modes.volunteer}</Text>
            <TouchableOpacity
              style={[
                styles.primaryCta,
                { backgroundColor: volunteerOnline ? '#15803D' : '#334155' },
              ]}
              onPress={() => setVolunteerOnline(!volunteerOnline)}
            >
              <Text style={styles.primaryCtaText}>
                {volunteerOnline ? 'Online (Receiving Nearby Requests)' : t.volunteer.goOnline}
              </Text>
            </TouchableOpacity>
            <Text style={styles.guidanceHeading}>{t.volunteer.guidanceTitle}</Text>
            {t.volunteer.guidanceRules.map((r, i) => (
              <Text key={i} style={styles.guidanceItem}>
                • {r}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFBF5' },
  emergencyBanner: {
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  emergencyText: { fontSize: 12, color: '#0F172A', marginBottom: 8 },
  rowGap: { flexDirection: 'row', gap: 8 },
  emergencyButton: { backgroundColor: '#0F172A', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8 },
  emergencyButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  container: { padding: 16, gap: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 24, fontWeight: '900', color: '#0F172A' },
  pitch: { fontSize: 12, color: '#475569' },
  langBtn: { borderWidth: 2, borderColor: '#0F172A', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  langBtnText: { fontWeight: '700', color: '#0F172A' },
  roleTabs: { flexDirection: 'row', gap: 8 },
  roleTab: { flex: 1, backgroundColor: '#E2E8F0', padding: 12, borderRadius: 12, alignItems: 'center' },
  roleTabActive: { backgroundColor: '#C2410C' },
  roleTabText: { fontWeight: '800', color: '#0F172A' },
  roleTabTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  serviceBtn: {
    borderWidth: 2,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  serviceBtnActive: { borderColor: '#C2410C', backgroundColor: '#FFF7ED' },
  serviceBtnTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', flex: 1 },
  servicePrice: { fontSize: 16, fontWeight: '800', color: '#C2410C' },
  estimateBox: { backgroundColor: '#0F172A', borderRadius: 14, padding: 16, marginTop: 8, gap: 8 },
  estimateLabel: { color: '#FDBA74', fontWeight: '700', fontSize: 13 },
  estimateValue: { color: '#FFFFFF', fontWeight: '900', fontSize: 28 },
  primaryCta: { backgroundColor: '#EA580C', padding: 16, borderRadius: 12, alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontWeight: '900', fontSize: 17 },
  guidanceHeading: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginTop: 12 },
  guidanceItem: { fontSize: 13, color: '#334155', lineHeight: 20 },
});
