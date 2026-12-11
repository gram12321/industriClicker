import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Menu, Text, TextInput } from 'react-native-paper';
import { getResource, RESOURCE_TYPES, type ResourceType } from '@/game/resources';
import { styles } from '@/ui/dashboard/helpers/dashboard.styles';
import { APP_ICONS } from '@/icons';
import { TooltipResourceIcon } from '@/ui/dashboard/components/Tooltip';

export function InventoryControlCard({
  onSetInventoryAmount,
}: {
  onSetInventoryAmount: (resourceType: ResourceType, amount: number, quality: number) => boolean;
}) {
  const [selectedResourceType, setSelectedResourceType] = useState<ResourceType>(RESOURCE_TYPES[0]);
  const [amountText, setAmountText] = useState('0');
  const [qualityText, setQualityText] = useState('1');
  const [isResourceMenuOpen, setIsResourceMenuOpen] = useState(false);
  const [updatedResourceType, setUpdatedResourceType] = useState<ResourceType | null>(null);
  const selectedResource = getResource(selectedResourceType);
  const amount = Number(amountText);
  const quality = Number(qualityText);
  const isAmountValid = amountText.trim().length > 0 && Number.isFinite(amount) && amount >= 0;
  const isQualityValid = qualityText.trim().length > 0 && Number.isFinite(quality) && quality > 0;

  const setInventoryAmount = () => {
    if (isAmountValid && isQualityValid && onSetInventoryAmount(selectedResourceType, amount, quality)) {
      setUpdatedResourceType(selectedResourceType);
    }
  };

  return (
    <Card mode="contained" style={[styles.featureCard, localStyles.card]}>
      <Card.Content style={styles.cardContent}>
        <Text style={localStyles.kicker}>INVENTORY / DEVELOPMENT</Text>
        <Text variant="titleLarge" style={localStyles.title}>Set inventory amount</Text>
        <Text style={styles.cardDescription}>Set the selected resource amount and quantity-weighted quality.</Text>
        <View style={styles.adminSalesOrderControls}>
          <Menu
            anchor={(
              <Button icon={() => <TooltipResourceIcon resourceType={selectedResourceType} />} mode="outlined" onPress={() => setIsResourceMenuOpen(true)}>
                {selectedResource.name}
              </Button>
            )}
            onDismiss={() => setIsResourceMenuOpen(false)}
            visible={isResourceMenuOpen}
          >
            {RESOURCE_TYPES.map((resourceType) => (
              <Menu.Item
                key={resourceType}
                leadingIcon={() => <TooltipResourceIcon resourceType={resourceType} />}
                onPress={() => { setSelectedResourceType(resourceType); setIsResourceMenuOpen(false); }}
                title={getResource(resourceType).name}
              />
            ))}
          </Menu>
          <TextInput
            accessibilityLabel="Inventory amount"
            dense
            keyboardType="decimal-pad"
            label="Amount"
            mode="outlined"
            onChangeText={(value) => setAmountText(value.replace(/[^0-9.]/g, ''))}
            style={styles.adminSalesOrderAmountInput}
            value={amountText}
          />
          <TextInput
            accessibilityLabel="Inventory quality"
            dense
            keyboardType="decimal-pad"
            label="Quality"
            mode="outlined"
            onChangeText={(value) => setQualityText(value.replace(/[^0-9.]/g, ''))}
            style={styles.adminSalesOrderAmountInput}
            value={qualityText}
          />
          <Button disabled={!isAmountValid || !isQualityValid} icon={APP_ICONS.pencil} mode="contained" onPress={setInventoryAmount}>
            Set amount
          </Button>
        </View>
        {updatedResourceType && (
          <Text style={styles.adminSuccessMessage}>
            {`Updated ${getResource(updatedResourceType).name} inventory.`}
          </Text>
        )}
      </Card.Content>
    </Card>
  );
}

const localStyles = StyleSheet.create({
  card: { backgroundColor: '#FFFCF5', borderColor: '#D8CFC0', borderRadius: 0, borderWidth: 1 },
  kicker: { color: '#B64D2B', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#172C35', fontWeight: '800' },
});
