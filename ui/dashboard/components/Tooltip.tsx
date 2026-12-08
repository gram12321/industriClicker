import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text as NativeText, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Modal, Portal, Surface, Text } from 'react-native-paper';
import { getResource, getResourceIcon, type ResourceType } from '@/game/resources';
import { getAppIconLabel, type AppIconKey, APP_ICONS } from '@/icons';
import { colors } from '@/theme';

type TooltipMessage = { title: string; content: ReactNode | null };
const TooltipContext = createContext<((message: TooltipMessage) => void) | null>(null);

export function TooltipProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<TooltipMessage | null>(null);
  const { height } = useWindowDimensions();

  return (
    <TooltipContext.Provider value={setMessage}>
      {children}
      <Portal>
        <Modal dismissable onDismiss={() => setMessage(null)} visible={message !== null} contentContainerStyle={tooltipStyles.modal}>
          <Surface elevation={5} style={tooltipStyles.surface}>
            <ScrollView contentContainerStyle={tooltipStyles.panelContent} showsVerticalScrollIndicator style={{ maxHeight: height * 0.68 }}>
              <View style={tooltipStyles.header}>
                <View style={tooltipStyles.headerIcon}><MaterialCommunityIcons color={tooltipColors.accent} name="information-variant" size={17} /></View>
                <Text accessibilityRole="header" style={tooltipStyles.title}>{message?.title}</Text>
              </View>
              {message?.content}
            </ScrollView>
          </Surface>
        </Modal>
      </Portal>
    </TooltipContext.Provider>
  );
}

export function TooltipSection({ children, title }: { children: ReactNode; title?: string }) {
  return <View style={tooltipStyles.section}>{title && <Text style={tooltipStyles.sectionTitle}>{title}</Text>}{children}</View>;
}

export function TooltipText({ children }: { children: ReactNode }) {
  return <Text style={tooltipStyles.body}>{children}</Text>;
}

export function TooltipRow({ label, monospaced = false, tone = 'default', value }: { label: string; monospaced?: boolean; tone?: 'default' | 'positive' | 'warning' | 'danger'; value: ReactNode }) {
  return <View style={tooltipStyles.row}><Text style={tooltipStyles.rowLabel}>{label}</Text><Text style={[tooltipStyles.rowValue, monospaced && tooltipStyles.mono, tone === 'positive' && tooltipStyles.positive, tone === 'warning' && tooltipStyles.warning, tone === 'danger' && tooltipStyles.danger]}>{value}</Text></View>;
}

function useShowTooltip(label: string, content?: ReactNode, title?: string) {
  const showTooltip = useContext(TooltipContext);
  const isShortLabel = label.length <= 42 && !/[.!?\n]/u.test(label);
  const body = content ?? buildTooltipBody(label, isShortLabel);
  return () => showTooltip?.({ title: title ?? (isShortLabel ? label.toUpperCase() : 'DETAILS'), content: body });
}

function buildTooltipBody(label: string, isShortLabel: boolean): ReactNode {
  if (isShortLabel) return <TooltipSection title="Reference"><TooltipRow label="Name" tone="positive" value={label} /></TooltipSection>;

  const formulaParts = label.match(/^(?:(.*?)\s*Formula:\s*)?(.+?)\s*=\s*([^=]+)$/u);
  if (formulaParts && /[+−*/×÷]/u.test(formulaParts[2] ?? '')) {
    return <>
      {formulaParts[1] && <TooltipSection title="Details"><TooltipText>{emphasizeValues(formulaParts[1].trim())}</TooltipText></TooltipSection>}
      <TooltipSection title="Calculation">
        <TooltipText><NativeText style={tooltipStyles.mono}>{emphasizeValues(formulaParts[2]!.trim())}</NativeText></TooltipText>
        <TooltipRow label="Result" tone="warning" value={formulaParts[3]!.trim().replace(/[.!?]$/u, '')} />
      </TooltipSection>
    </>;
  }

  const sentences = label.split(/(?<=[.!?])\s+(?=[A-Z0-9])/u).map((part) => part.trim()).filter(Boolean);
  const rows = sentences.map((sentence, index) => {
    const colon = sentence.indexOf(':');
    if (colon > 0 && colon < 42) return <TooltipRow key={`row-${index}`} label={sentence.slice(0, colon).trim()} value={emphasizeValues(sentence.slice(colon + 1).replace(/[.!?]$/u, '').trim())} />;
    return <TooltipText key={`text-${index}`}>{emphasizeValues(sentence.replace(/[.!?]$/u, ''))}</TooltipText>;
  });
  return <TooltipSection title={sentences.length > 1 ? 'Details' : 'Explanation'}>{rows}</TooltipSection>;
}

function emphasizeValues(value: string): ReactNode {
  const parts = value.split(/(−?\d[\d.,]*(?:\s*(?:%|€|×|\/min|min|kg|units?))?)/gu);
  return parts.map((part, index) => {
    if (!/^−?\d/u.test(part)) return part;
    return <NativeText key={`value-${index}`} style={tooltipStyles.number}>{part}</NativeText>;
  });
}

export function Tooltip({ children, content, label, style, title }: { children: ReactNode; content?: ReactNode; label: string; style?: StyleProp<ViewStyle>; title?: string }) {
  const showTooltip = useShowTooltip(label, content, title);
  return <Pressable accessibilityLabel={`Show ${label}`} accessibilityRole="button" onPress={(event) => { event.stopPropagation(); showTooltip(); }} style={style}>{children}</Pressable>;
}

export function TooltipMaterialIcon({ color, content, label, name, size, style, title }: { color?: string; content?: ReactNode; label: string; name: string; size: number; style?: StyleProp<ViewStyle>; title?: string }) {
  const showTooltip = useShowTooltip(label, content, title);
  return <Pressable accessibilityLabel={`Show ${label}`} accessibilityRole="button" onPress={(event) => { event.stopPropagation(); showTooltip(); }} style={style}><MaterialCommunityIcons color={color} name={name as never} size={size} /></Pressable>;
}

export function TooltipAppIcon({ color, iconKey, label = getAppIconLabel(iconKey), size, style }: { color?: string; iconKey: AppIconKey; label?: string; size: number; style?: StyleProp<ViewStyle> }) {
  return <TooltipMaterialIcon color={color} label={label} name={APP_ICONS[iconKey]} size={size} style={style} />;
}

/** Inline emoji icon for resource and recipe labels. */
export function TooltipTextIcon({ children, label, style }: { children: string; label: string; style?: StyleProp<TextStyle> }) {
  const showTooltip = useShowTooltip(label);
  return <Text accessibilityLabel={`Show ${label}`} accessibilityRole={Platform.OS === 'web' ? undefined : 'button'} onPress={(event) => { event.stopPropagation(); showTooltip(); }} style={style}>{children}</Text>;
}

export function TooltipResourceIcon({ resourceType, style }: { resourceType: ResourceType; style?: StyleProp<TextStyle> }) {
  return <TooltipTextIcon label={getResource(resourceType).name} style={style}>{getResourceIcon(resourceType)}</TooltipTextIcon>;
}

const tooltipColors = { accent: '#D5F9E7', background: colors.primary, border: '#8AB4A6', danger: '#FFE0DB', muted: '#E4F1EB', positive: '#D5F9E7', text: colors.onDark, warning: '#FFE3A0' } as const;

const tooltipStyles = {
  body: { color: tooltipColors.muted, fontSize: 12, lineHeight: 19 } as const,
  header: { alignItems: 'center', flexDirection: 'row', gap: 8 } satisfies ViewStyle,
  headerIcon: { alignItems: 'center', backgroundColor: '#17483C', borderRadius: 12, height: 23, justifyContent: 'center', width: 23 } satisfies ViewStyle,
  modal: { alignItems: 'stretch', justifyContent: 'center', margin: 20 } satisfies ViewStyle,
  mono: { fontFamily: Platform.select({ android: 'monospace', default: 'monospace' }) } as const,
  number: { color: tooltipColors.accent } as const,
  panelContent: { gap: 8, padding: 12 } satisfies ViewStyle,
  positive: { color: tooltipColors.positive } as const,
  danger: { color: tooltipColors.danger } as const,
  row: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'space-between' } satisfies ViewStyle,
  rowLabel: { color: tooltipColors.muted, flexShrink: 1, fontSize: 11, lineHeight: 17 } as const,
  rowValue: { color: tooltipColors.text, flexShrink: 1, fontSize: 11, fontWeight: '600', lineHeight: 17, textAlign: 'right' } as const,
  section: { borderTopColor: tooltipColors.border, borderTopWidth: StyleSheet.hairlineWidth, gap: 5, paddingTop: 7 },
  sectionTitle: { color: tooltipColors.text, fontSize: 11, fontWeight: '700', lineHeight: 16 } as const,
  surface: { backgroundColor: tooltipColors.background, borderColor: tooltipColors.border, borderRadius: 7, borderWidth: 1, maxWidth: 480, padding: 2, shadowColor: '#000000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 18, width: '100%' } satisfies ViewStyle,
  title: { color: tooltipColors.text, flex: 1, fontSize: 12, fontWeight: '700', lineHeight: 17 } as const,
  warning: { color: tooltipColors.warning } as const,
};
