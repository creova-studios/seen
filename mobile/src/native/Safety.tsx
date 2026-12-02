import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_NOTE_LENGTH, api, ServiceError } from '@seen/services';
import { MAX_DETAILS, REPORT_REASONS, type ReportReason } from '@seen/data/reportService';
import type { StringKey } from '@seen/i18n/strings';
import { t } from './data';
import { useApp } from './storage';
import { c, font, radius, space } from './theme';
import { Button, Press } from './ui';

function Sheet({ visible, onClose, title, description, children, footer }: { visible: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer: ReactNode }) {
  const { lang } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('guest.auth.close', lang)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]}>
          <View style={styles.grab} />
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {description ? <Text style={styles.body}>{description}</Text> : null}
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ paddingBottom: space.md }}>
            {children}
          </ScrollView>
          <View style={{ gap: space.sm }}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function reportError(e: unknown, lang: Parameters<typeof t>[1]): string {
  if (e instanceof ServiceError) {
    if (e.code === 'forbidden') return t('report.err.signin', lang);
    if (e.code === 'conflict') return t('report.err.dup', lang);
    if (e.code === 'offline') return t('auth.offline', lang);
  }
  return t('report.err.generic', lang);
}

export function ReportSheet({ visible, onClose, targetType, targetId, targetTitle }: { visible: boolean; onClose: () => void; targetType: 'story' | 'creator'; targetId: string; targetTitle: string }) {
  if (!visible) return null;
  return <ReportBody onClose={onClose} targetType={targetType} targetId={targetId} targetTitle={targetTitle} />;
}

function ReportBody({ onClose, targetType, targetId, targetTitle }: { onClose: () => void; targetType: 'story' | 'creator'; targetId: string; targetTitle: string }) {
  const { lang } = useApp();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const noun = targetType === 'story' ? 'story' : 'profile';

  const submit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.reports.submit({ targetType, targetId, targetTitle, reason, details });
      setSent(true);
    } catch (e) {
      setError(reportError(e, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={sent ? t('report.title.sent', lang) : t(`report.title.${noun}` as StringKey, lang)}
      description={sent ? undefined : t('report.desc', lang)}
      footer={
        sent ? (
          <Button label={t('report.done', lang)} onPress={onClose} />
        ) : (
          <Button label={busy ? '…' : t('report.send', lang)} onPress={submit} style={!reason || busy ? { opacity: 0.4 } : undefined} />
        )
      }
    >
      {sent ? (
        <Text style={styles.thanks}>{t(`report.thanks.${noun}` as StringKey, lang)}</Text>
      ) : (
        <View style={{ gap: space.lg }}>
          <Text style={styles.label}>{t('report.why', lang)}</Text>
          <View style={{ gap: space.sm }}>
            {REPORT_REASONS.map(r => {
              const selected = reason === r.value;
              const label = t(`report.reason.${r.value}.label` as StringKey, lang);
              return (
                <Press
                  key={r.value}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  onPress={() => setReason(r.value)}
                  style={[styles.reason, selected && styles.reasonOn]}
                >
                  <Text style={[styles.reasonLabel, selected && { color: '#000' }]}>{selected ? '✓ ' : ''}{label}</Text>
                  <Text style={[styles.reasonDesc, selected && { color: 'rgba(0,0,0,0.65)' }]}>{t(`report.reason.${r.value}.desc` as StringKey, lang)}</Text>
                </Press>
              );
            })}
          </View>
          <View>
            <Text style={styles.label}>{t('report.detail', lang)}</Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              maxLength={MAX_DETAILS}
              multiline
              placeholder={t('report.placeholder', lang)}
              placeholderTextColor={c.muted}
              accessibilityLabel={t('report.detail', lang)}
              style={styles.input}
            />
            <Text style={styles.counter}>{details.length}/{MAX_DETAILS}</Text>
          </View>
          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        </View>
      )}
    </Sheet>
  );
}

function noteError(e: unknown, lang: Parameters<typeof t>[1]): string {
  if (e instanceof ServiceError) {
    if (e.code === 'forbidden') return t('note.err.signin', lang);
    if (e.code === 'rate_limited') return t('note.err.limit', lang);
    if (e.code === 'invalid') return t('note.err.invalid', lang);
    if (e.code === 'offline') return t('auth.offline', lang);
  }
  return t('note.err.generic', lang);
}

export function NoteSheet({ visible, onClose, storyId, storyTitle }: { visible: boolean; onClose: () => void; storyId: string; storyTitle: string }) {
  if (!visible) return null;
  return <NoteBody onClose={onClose} storyId={storyId} storyTitle={storyTitle} />;
}

function NoteBody({ onClose, storyId, storyTitle }: { onClose: () => void; storyId: string; storyTitle: string }) {
  const { lang } = useApp();
  const [body, setBody] = useState('');
  const [named, setNamed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.notes.send(storyId, body, { named });
      setSent(true);
    } catch (e) {
      setError(noteError(e, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={sent ? t('note.sentTitle', lang) : t('note.title', lang)}
      description={sent ? undefined : t('note.desc', lang, { title: storyTitle })}
      footer={
        sent ? (
          <Button label={t('note.done', lang)} onPress={onClose} />
        ) : (
          <Button label={busy ? '…' : t('note.send', lang)} onPress={send} style={!body.trim() || busy ? { opacity: 0.4 } : undefined} />
        )
      }
    >
      {sent ? (
        <Text style={styles.thanks}>{t('note.thanks', lang)}</Text>
      ) : (
        <View style={{ gap: space.lg }}>
          <View>
            <Text style={styles.label}>{t('note.label', lang)}</Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              maxLength={MAX_NOTE_LENGTH}
              multiline
              placeholder={t('note.placeholder', lang)}
              placeholderTextColor={c.muted}
              accessibilityLabel={t('note.label', lang)}
              style={[styles.input, { minHeight: 120, textAlignVertical: 'top' }]}
            />
            <Text style={styles.counter}>{body.length} / {MAX_NOTE_LENGTH}</Text>
          </View>
          <Press accessibilityRole="button" accessibilityState={{ selected: named }} onPress={() => setNamed(v => !v)} style={styles.toggleRow}>
            <View style={[styles.check, named && styles.checkOn]}>{named ? <Text style={{ color: '#000', fontSize: 12 }}>✓</Text> : null}</View>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>{t('note.named', lang)}</Text>
              <Text style={styles.reasonDesc}>{t('note.namedHint', lang)}</Text>
            </View>
          </Press>
          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        </View>
      )}
    </Sheet>
  );
}

export function ConfirmSheet({ visible, onClose, title, body, confirmLabel, cancelLabel, destructive, onConfirm }: { visible: boolean; onClose: () => void; title: string; body: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean; onConfirm: () => void }) {
  const { lang } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} accessibilityViewIsModal>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('guest.auth.close', lang)} />
        <View style={[styles.confirm, { marginBottom: insets.bottom + space.xl }]}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <Pressable accessibilityRole="button" onPress={() => { onConfirm(); }} style={[styles.confirmBtn, destructive && { backgroundColor: c.error }]}>
            <Text style={styles.confirmText}>{confirmLabel}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>{cancelLabel ?? t('report.done', lang)}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: { backgroundColor: c.elevated, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderWidth: 1, borderColor: c.border, paddingHorizontal: space.xl, paddingTop: space.md, maxHeight: '88%' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginBottom: space.lg },
  title: { color: c.text, fontFamily: font.display, fontSize: 26 },
  body: { color: c.secondary, fontSize: 15, lineHeight: 22, marginTop: space.sm },
  label: { color: c.secondary, fontSize: 13, marginBottom: 6 },
  input: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, color: c.text, paddingHorizontal: space.lg, paddingVertical: space.md, fontSize: 16 },
  counter: { color: c.muted, fontSize: 12, marginTop: space.xs, textAlign: 'right' },
  reason: { borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: space.md },
  reasonOn: { backgroundColor: '#fff', borderColor: '#fff' },
  reasonLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  reasonDesc: { color: c.muted, fontSize: 13, marginTop: 2 },
  toggleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 44 },
  check: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkOn: { backgroundColor: '#fff', borderColor: '#fff' },
  toggleLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
  error: { color: c.error, fontSize: 14 },
  thanks: { color: c.secondary, fontSize: 15, lineHeight: 22, paddingVertical: space.lg, textAlign: 'center' },
  confirm: { position: 'absolute', left: space.xl, right: space.xl, bottom: 0, backgroundColor: c.elevated, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space.xl },
  confirmBtn: { minHeight: 48, borderRadius: radius.pill, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginTop: space.lg },
  confirmText: { color: '#000', fontSize: 13, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  cancelBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  cancelText: { color: c.secondary, fontSize: 14 },
});
