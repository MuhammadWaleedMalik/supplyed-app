import React from 'react';
import { Text, View } from 'react-native';
import { useDegreeVerification } from '../../feature/degreeVerification/hooks/useDegreeVerification';
import Button from '../Ui/Button';
import Checkbox from '../Ui/Checkbox';
import Input from '../Ui/Input';
import Select from '../Ui/Select';
import { useSettingsStyles } from '../dashboard/settingsStyles';
import VerifiedDegreeCard from './VerifiedDegreeCard';

export default function DegreeVerificationCard() {
  const styles = useSettingsStyles();
  const degree = useDegreeVerification();
  if (degree.status?.available === false) return null;
  const check = degree.status?.degreeCheck;
  const disabled = degree.busy || degree.loading;

  return (
    <View style={styles.card}>
      <Text style={styles.recordValue}>Degree verification (optional)</Text>
      <Text style={styles.cardNote}>
        Verify your qualification with your university through Hedd. This is
        optional and does not hold up onboarding.
      </Text>
      {degree.loading ? (
        <Text style={styles.cardNote}>Checking degree verification…</Text>
      ) : null}
      {check?.state === 'VERIFIED' ? (
        <VerifiedDegreeCard degree={check.degree} />
      ) : null}
      {check?.state === 'IN_PROGRESS' ? (
        <Text style={styles.cardNote}>
          Your check is in progress with {check.institutionName}.
          {check.dueDate
            ? ' Estimated response: ' +
              new Date(check.dueDate).toLocaleDateString('en-GB', {
                timeZone: 'Europe/London',
              }) +
              '.'
            : ''}{' '}
          University checks take time. You can check again later.
        </Text>
      ) : null}
      {check?.state === 'NOT_VERIFIED' ? (
        <Text style={styles.cardNote}>
          Degree not verified.{' '}
          {check.notes || 'Check your details before starting a new check.'}
        </Text>
      ) : null}
      {degree.status && !degree.status.canStart && !check ? (
        <Text style={styles.cardNote}>
          Complete identity verification before starting a degree check.
        </Text>
      ) : null}
      {degree.status?.canStart ? (
        <>
          {degree.status.identity ? (
            <Text style={styles.cardNote}>
              Verified identity: {degree.status.identity.firstNames}{' '}
              {degree.status.identity.lastName}. Date of birth:{' '}
              {degree.status.identity.dateOfBirth}. These verified details will
              be used for your check.
            </Text>
          ) : (
            <>
              <Text style={styles.cardNote}>
                This test account is allowed to enter identity details for the
                check.
              </Text>
              <Input
                label="First names"
                value={degree.form.firstNames}
                maxLength={120}
                onChangeText={value => degree.change('firstNames', value)}
                error={degree.fieldErrors.firstNames}
                disabled={disabled}
              />
              <Input
                label="Surname"
                value={degree.form.lastName}
                maxLength={60}
                onChangeText={value => degree.change('lastName', value)}
                error={degree.fieldErrors.lastName}
                disabled={disabled}
              />
              <Input
                label="Date of birth (YYYY-MM-DD)"
                value={degree.form.dateOfBirth}
                maxLength={10}
                onChangeText={value => degree.change('dateOfBirth', value)}
                error={degree.fieldErrors.dateOfBirth}
                disabled={disabled}
              />
            </>
          )}
          <Select
            placeholder="Choose your university"
            label="University"
            value={degree.form.institutionId}
            options={(degree.institutions?.institutions || []).map(item => ({
              value: String(item.id),
              label: item.name,
            }))}
            onChange={value => degree.change('institutionId', value)}
            error={degree.fieldErrors.institutionId}
            disabled={disabled}
          />
          <Input
            label="Course name"
            value={degree.form.courseName}
            maxLength={120}
            onChangeText={value => degree.change('courseName', value)}
            error={degree.fieldErrors.courseName}
            disabled={disabled}
          />
          <Input
            label="Qualification (for example, BSc Hons)"
            value={degree.form.qualificationType}
            maxLength={60}
            onChangeText={value => degree.change('qualificationType', value)}
            error={degree.fieldErrors.qualificationType}
            disabled={disabled}
          />
          <Input
            label="Classification (for example, 2:1 or Pass)"
            value={degree.form.classification}
            maxLength={60}
            onChangeText={value => degree.change('classification', value)}
            error={degree.fieldErrors.classification}
            disabled={disabled}
          />
          <Input
            label="Year awarded"
            number
            maxLength={4}
            value={degree.form.yearOfAward}
            onChangeText={value => degree.change('yearOfAward', value)}
            error={degree.fieldErrors.yearOfAward}
            disabled={disabled}
          />
          <Input
            label="Surname while studying, if different"
            required={false}
            maxLength={60}
            value={degree.form.lastNameAtStudy}
            onChangeText={value => degree.change('lastNameAtStudy', value)}
            error={degree.fieldErrors.lastNameAtStudy}
            disabled={disabled}
          />
          <Text style={styles.cardNote}>
            Download your university's consent form, sign it, then upload it
            here. PDF, JPEG, PNG or TIFF, up to 5 MB.
          </Text>
          <Button
            title="Download consent form"
            variant="outline"
            disabled={disabled || !degree.form.institutionId}
            onPress={degree.openConsentForm}
          />
          <Button
            title={
              degree.file
                ? 'Replace signed consent form'
                : 'Choose signed consent form'
            }
            variant="outline"
            disabled={disabled || !degree.form.institutionId}
            onPress={degree.chooseFile}
          />
          {degree.file ? (
            <Text style={styles.cardNote}>{degree.file.name}</Text>
          ) : null}
          <Checkbox
            label="I have signed this consent form and agree to my degree details being checked with the university through Hedd."
            checked={degree.consent}
            onChange={degree.setConsent}
            disabled={disabled}
          />
          <Button
            title="Submit degree check"
            disabled={
              disabled || degree.needsRefresh || !degree.file || !degree.consent
            }
            loading={degree.busy}
            onPress={degree.submit}
          />
        </>
      ) : null}
      {degree.notice ? (
        <Text style={styles.success}>{degree.notice}</Text>
      ) : null}
      {degree.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {degree.error}
        </Text>
      ) : null}
      {degree.needsRefresh ? (
        <Text style={styles.cardNote}>
          Check the latest status before submitting again. Your details have
          been kept.
        </Text>
      ) : null}
      <Button
        title="Check degree status"
        variant="link"
        disabled={disabled}
        onPress={degree.refresh}
      />
    </View>
  );
}
