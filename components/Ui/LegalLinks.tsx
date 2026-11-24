import React from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { PAYMENT_WEB_ORIGIN } from '../../constants/env';
import Button from './Button';

export default function LegalLinks() {
  async function openPage(page: string) {
    try {
      await Linking.openURL(`${PAYMENT_WEB_ORIGIN}${page}`);
    } catch {
      Alert.alert('Page unavailable', 'Please try opening the page again.');
    }
  }

  return (
    <View style={styles.row}>
      <Button
        title="Privacy policy"
        variant="link"
        onPress={() => openPage('/terms#privacy')}
      />
      <Button
        title="Terms and conditions"
        variant="link"
        onPress={() => openPage('/terms')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
