import React from 'react';
import { Text, View } from 'react-native';
import type { VerifiedDegree } from '../../feature/degreeVerification/apis/degreeVerificationApi';
import { useSettingsStyles } from '../dashboard/settingsStyles';

export default function VerifiedDegreeCard({
  degree,
}: {
  degree?: VerifiedDegree | null;
}) {
  const styles = useSettingsStyles();
  if (!degree) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.success}>Degree verified</Text>
      <Text style={styles.recordValue}>{degree.institutionName}</Text>
      {[
        degree.qualificationType,
        degree.courseName,
        degree.classification,
        degree.yearOfAward,
      ]
        .filter(value => value !== null && value !== '')
        .map((value, index) => (
          <Text key={index} style={styles.cardNote}>
            {value}
          </Text>
        ))}
    </View>
  );
}
