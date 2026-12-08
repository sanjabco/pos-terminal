import React, { useRef, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { apiRequest, getApiErrorMessage } from '../services/api';
import { colors, fonts } from '../theme/colors';
import { FooterBar, FooterButton } from './FooterBar';
import { PosTopBar } from './PosTopBar';

export function BusinessCardModal({ onClose, onQueued }: {
    onClose: () => void;
    onQueued: (message: string) => void;
}) {
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');
    const [sending, setSending] = useState(false);
    const inFlight = useRef(false);
    const request = useRef<{ phone: string; id: string }>();
    const validPhone = /^09[0-9]{9}$/.test(phone);

    const close = () => {
        if (!inFlight.current) onClose();
    };

    const send = async () => {
        if (!validPhone || inFlight.current) return;
        inFlight.current = true;
        setSending(true);
        setError('');
        if (request.current?.phone !== phone) {
            request.current = { phone, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
        }
        try {
            const response = await apiRequest<{ Code: number; Message: string | string[]; Data?: { queued: boolean } }>(
                'POST', '/pos/business-card', { phoneNumber: phone, requestId: request.current.id },
            );
            if (response.Code === 200 && response.Data?.queued) {
                onQueued(typeof response.Message === 'string' ? response.Message : 'ارسال کارت ویزیت در صف ثبت شد');
                return;
            }
            setError(typeof response.Message === 'string' && response.Code < 500
                ? response.Message : 'ارسال کارت ویزیت در دسترس نیست');
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'خطا در ثبت ارسال کارت ویزیت'));
        } finally {
            inFlight.current = false;
            setSending(false);
        }
    };

    return (
        <Modal visible onRequestClose={close}>
            <View style={styles.container}>
                <PosTopBar title="کارت ویزیت" onBack={close} />
                <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
                    <Text style={styles.label}>شماره موبایل مشتری</Text>
                    <TextInput
                        accessibilityLabel="شماره موبایل مشتری"
                        value={phone}
                        onChangeText={value => {
                            setPhone(value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? '۰' : '٠').charCodeAt(0)))
                                .replace(/[^0-9]/g, '').slice(0, 11));
                            setError('');
                        }}
                        keyboardType="phone-pad"
                        placeholder="09123456789"
                        placeholderTextColor={colors.inkSoft}
                        editable={!sending}
                        style={styles.input}
                    />
                    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
                </KeyboardAwareScrollView>
                <FooterBar compact>
                    <FooterButton label="ثبت و ارسال" onPress={send} disabled={!validPhone} loading={sending} compact />
                </FooterBar>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16 },
    label: { color: colors.ink, fontFamily: fonts.bold, textAlign: 'right', marginBottom: 8 },
    input: {
        color: colors.ink, backgroundColor: colors.surface, borderColor: colors.line,
        borderWidth: 1, borderRadius: 12, padding: 12, textAlign: 'left',
    },
    error: { marginTop: 8, color: colors.danger, fontFamily: fonts.medium, textAlign: 'right' },
});
