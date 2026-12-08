import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { API_BASE_URL, type LineDetail, type MenuPriceChoice, type MenuSelection } from '../services/api';
import { useServiceContext, type Service } from '../providers/ServiceProvider';
import { quoteMenuProduct } from '../utils/menuPricing';
import { formatNumberWithSeparator } from '../utils/currency';
import { fonts } from '../theme/colors';

const palette = { page: '#FBF6EE', paper: '#FFFFFF', ink: '#2B2B2B', muted: '#6B655A', line: '#EDE5D8', orange: '#F26B1D', dark: '#A6410B', tint: '#FFF0E3' };
const money = (price: number) => `${formatNumberWithSeparator(price)} ریال`;

function Price({ item }: { item: MenuPriceChoice }) {
    return <View>
        {item.specialPrice != null && <Text style={styles.oldPrice}>{money(item.price)}</Text>}
        <Text style={styles.price}>{money(item.specialPrice ?? item.price)}</Text>
    </View>;
}

const cartTotal = (items: Service[]) => items.reduce((sum, item) => sum + Number(item.amount || 0), 0);

function updateQuantity(items: Service[], id: string, delta: number) {
    const total = cartTotal(items);
    return items.flatMap(item => {
        if (item.id !== id || !item.quantity) return [item];
        const unitPrice = Number(item.amount) / item.quantity;
        const quantity = item.quantity + delta;
        if (quantity < 1) return [];
        const amount = unitPrice * quantity;
        if (quantity > 2147483647 || !Number.isSafeInteger(amount) || !Number.isSafeInteger(total + unitPrice * delta)) return [item];
        return [{ ...item, amount: String(amount), quantity }];
    });
}

export default function PosMenu({ lines, onCheckout }: { lines: LineDetail[]; onCheckout: () => void }) {
    const { selectedServices, setSelectedServices, getTotalAmount } = useServiceContext();
    const [group, setGroup] = useState('');
    const [cart, setCart] = useState(false);
    const [product, setProduct] = useState<LineDetail | null>(null);
    const [selection, setSelection] = useState<MenuSelection>({});

    const groups = [...new Set(lines.flatMap(line => line.menuFoodGroupTitle ? [line.menuFoodGroupTitle] : []))];
    const visibleLines = group && groups.includes(group) ? lines.filter(line => line.menuFoodGroupTitle === group) : lines;
    const count = selectedServices.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
    const total = getTotalAmount();
    const quote = product && quoteMenuProduct(product, selection);

    function add(line: LineDetail, picked: MenuSelection) {
        const pricing = quoteMenuProduct(line, picked);
        if (!pricing) return;
        const id = `${line.id}:${JSON.stringify([picked.optionIndex ?? null, picked.addonIndexes ?? []])}`;
        setSelectedServices(current => {
            if (current.some(item => item.id === id)) return updateQuantity(current, id, 1);
            if (current.length >= 100 || !Number.isSafeInteger(cartTotal(current) + pricing.unitPrice)) return current;
            return [...current, {
                id, title: line.title, amount: String(pricing.unitPrice), quantity: 1,
                menuSelection: { addonIndexes: [], ...picked, choiceTitles: pricing.choiceTitles },
            }];
        });
        setProduct(null);
    }

    function changeQuantity(id: string, delta: number) {
        setSelectedServices(current => updateQuantity(current, id, delta));
    }

    return <View style={styles.page}>
        {groups.length > 0 && <View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {['', ...groups].map(name => (
                    <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: group === name }}
                        style={[styles.chip, group === name && styles.activeChip]} onPress={() => setGroup(name)}>
                        <Text style={styles.text}>{name || 'همه'}</Text>
                    </Pressable>
                ))}
            </ScrollView>
        </View>}
        <ScrollView contentContainerStyle={styles.grid}>
            {!lines.length && <Text style={styles.text}>محصولی برای این شعبه ثبت نشده است.</Text>}
            {visibleLines.map(line => {
                const option = line.menuPricing?.option;
                const price = option ? Math.min(...option.choices.map(item => item.specialPrice ?? item.price)) : line.fixedPrice;
                const quantity = selectedServices.filter(item => parseInt(item.id, 10) === line.id)
                    .reduce((sum, item) => sum + (item.quantity ?? 0), 0);
                return <Pressable key={line.id} accessibilityRole="button" accessibilityLabel={`افزودن ${line.title}`}
                    disabled={!price || !Number.isFinite(price)} style={styles.card} onPress={() => {
                        if (option || line.menuPricing?.addons.length) {
                            setSelection({ addonIndexes: [] });
                            setProduct(line);
                        } else add(line, {});
                    }}>
                    {line.menuImage ? <Image style={styles.image} resizeMode="cover"
                        source={{ uri: API_BASE_URL.replace(/\/api$/, '') + line.menuImage }} />
                        : <View style={[styles.image, styles.placeholder]}><Text style={styles.text}>س</Text></View>}
                    <View style={styles.cardBody}>
                        <Text style={styles.title}>{line.title}</Text>
                        {line.description && line.description !== line.title && <Text style={styles.muted} numberOfLines={2}>{line.description}</Text>}
                        {!option && line.regularPrice != null && price != null && line.regularPrice > price &&
                            <Text style={styles.oldPrice}>{money(line.regularPrice)}</Text>}
                        <Text style={styles.price}>{price && Number.isFinite(price) ? `${option ? 'از ' : ''}${money(price)}` : 'قیمت تعیین نشده'}</Text>
                    </View>
                    {quantity > 0 && <View style={styles.badge}><Text style={styles.text}>{quantity.toLocaleString('fa-IR')}</Text></View>}
                </Pressable>;
            })}
        </ScrollView>
        <View style={styles.footer}>
            <Pressable accessibilityRole="button" disabled={!count} style={[styles.primary, !count && styles.disabled]} onPress={() => setCart(true)}>
                <Text style={styles.title}>سفارش{count ? ` · ${count.toLocaleString('fa-IR')} قلم` : ''}</Text>
                <Text style={styles.title}>{money(total)}</Text>
            </Pressable>
        </View>
        <Modal transparent animationType="slide" visible={Boolean(product) || cart} onRequestClose={() => {
            if (product) setProduct(null);
            else setCart(false);
        }}>
            <View style={styles.overlay}>
                <View style={styles.sheet}>
                    <View style={styles.row}>
                        <Text style={styles.title}>{product?.title ?? 'سفارش'}</Text>
                        <Pressable style={styles.chip} onPress={() => product ? setProduct(null) : setCart(false)}>
                            <Text style={styles.text}>بستن</Text>
                        </Pressable>
                    </View>
                    <ScrollView style={styles.sheetScroll}>
                        {product ? <>
                            {product.menuPricing?.option && <Text style={styles.title}>{product.menuPricing.option.title}</Text>}
                            {product.menuPricing?.option?.choices.map((item, index) => {
                                const checked = selection.optionIndex === index;
                                return <Pressable key={item.title} accessibilityRole="radio" accessibilityState={{ checked }}
                                    style={[styles.choice, checked && styles.activeChip]}
                                    onPress={() => setSelection(current => ({ ...current, optionIndex: index }))}>
                                    <Text style={styles.text}>{checked ? '✓ ' : ''}{item.title}</Text><Price item={item} />
                                </Pressable>;
                            })}
                            {!!product.menuPricing?.addons.length && <Text style={styles.title}>افزودنی‌ها</Text>}
                            {product.menuPricing?.addons.map((item, index) => {
                                const indexes = selection.addonIndexes ?? [];
                                const checked = indexes.includes(index);
                                return <Pressable key={item.title} accessibilityRole="checkbox" accessibilityState={{ checked }}
                                    style={[styles.choice, checked && styles.activeChip]}
                                    onPress={() => setSelection({ ...selection, addonIndexes: checked
                                        ? indexes.filter(value => value !== index) : [...indexes, index].sort((a, b) => a - b) })}>
                                    <Text style={styles.text}>{checked ? '✓ ' : ''}{item.title}</Text><Price item={item} />
                                </Pressable>;
                            })}
                        </> : selectedServices.map(item => <View key={item.id} style={styles.cartItem}>
                            <View style={styles.itemText}>
                                <Text style={styles.title}>{item.title}</Text>
                                {!!item.menuSelection?.choiceTitles?.length && <Text style={styles.muted}>{item.menuSelection.choiceTitles.join('، ')}</Text>}
                                <Text style={styles.price}>{money(Number(item.amount))}</Text>
                            </View>
                            <View style={styles.stepper}>
                                <Pressable accessibilityLabel={`افزایش تعداد ${item.title}`} style={styles.step} onPress={() => changeQuantity(item.id, 1)}><Text style={styles.price}>＋</Text></Pressable>
                                <Text style={styles.text}>{item.quantity}</Text>
                                <Pressable accessibilityLabel={`کاهش تعداد ${item.title}`} style={styles.step} onPress={() => changeQuantity(item.id, -1)}><Text style={styles.price}>−</Text></Pressable>
                            </View>
                        </View>)}
                        {!product && !count && <Text style={styles.muted}>سفارش خالی است.</Text>}
                    </ScrollView>
                    <Pressable accessibilityRole="button" style={[styles.primary, (product ? !quote : !count) && styles.disabled]}
                        disabled={product ? !quote : !count}
                        onPress={() => {
                            if (product) add(product, selection);
                            else { setCart(false); onCheckout(); }
                        }}>
                        <Text style={styles.title}>{product ? 'افزودن به سفارش' : 'ادامه به پرداخت'}</Text>
                        <Text style={styles.title}>{money(product ? quote?.unitPrice ?? 0 : total)}</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    </View>;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: palette.page },
    chips: { flexDirection: 'row-reverse', gap: 8, padding: 12 },
    chip: { backgroundColor: palette.tint, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 8 },
    activeChip: { backgroundColor: palette.orange },
    grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, padding: 12 },
    card: { width: '48.5%', borderRadius: 16, overflow: 'hidden', backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1 },
    image: { width: '100%', aspectRatio: 16 / 9, backgroundColor: palette.tint },
    placeholder: { justifyContent: 'center', alignItems: 'center' },
    cardBody: { flex: 1, padding: 10, gap: 3 },
    badge: { position: 'absolute', top: 8, left: 8, backgroundColor: palette.orange, borderRadius: 16, minWidth: 28, padding: 4, alignItems: 'center' },
    text: { fontFamily: fonts.medium, textAlign: 'right', color: palette.ink },
    title: { fontFamily: fonts.bold, textAlign: 'right', color: palette.ink },
    muted: { fontFamily: fonts.regular, textAlign: 'right', fontSize: 12, color: palette.muted },
    price: { fontFamily: fonts.bold, textAlign: 'right', color: palette.dark },
    oldPrice: { fontFamily: fonts.regular, textAlign: 'right', color: palette.muted, fontSize: 11, textDecorationLine: 'line-through' },
    footer: { padding: 12, backgroundColor: palette.paper, borderTopColor: palette.line, borderTopWidth: 1 },
    primary: { minHeight: 52, borderRadius: 16, backgroundColor: palette.orange, paddingHorizontal: 14, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
    disabled: { backgroundColor: palette.line },
    overlay: { flex: 1, backgroundColor: '#1e160a73', justifyContent: 'flex-end' },
    sheet: { backgroundColor: palette.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, maxHeight: '88%', gap: 8 },
    sheetScroll: { flexGrow: 0 },
    row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    choice: { backgroundColor: palette.page, borderRadius: 12, padding: 10, marginVertical: 4, flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    cartItem: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: palette.line },
    itemText: { flex: 1 },
    stepper: { flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: palette.page, borderRadius: 12 },
    step: { padding: 10 },
});
