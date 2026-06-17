import React, { useState, useEffect, useCallback } from 'react'
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  RefreshControl,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { MessageSquare, MapPin } from 'lucide-react-native'
import { useSession } from '../../src/providers/SessionProvider'
import { supabase } from '../../src/lib/supabase'
import { COLORS, SPACING, TYPE, RADII, NUMERIC } from '../../src/theme/theme'
import { formatDate } from '../../src/utils/format'
import ChatThread from '../../src/components/ChatThread'
import { Card, StatusBadge, EmptyState } from '../../src/ui'

interface LeadThread {
  id: string
  property_id: string
  status: string
  created_at: string
  property: {
    id: string
    address: string
    city: string
  }
  lastMessage?: string
  lastMessageAt?: string
}

const IS_WEB = Platform.OS === 'web'
const MAX_CONTENT_WIDTH = 800

export default function MessagesScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const { session, role, isDemo } = useSession()
  const [threads, setThreads] = useState<LeadThread[]>([])
  const [loading, setLoading] = useState(true)
  const [activeLead, setActiveLead] = useState<LeadThread | null>(null)

  const fetchThreads = useCallback(async () => {
    if (!session?.user.id || isDemo) {
      setLoading(false)
      return
    }

    setLoading(true)
    const { data, error } = await supabase
      .from('leads')
      .select(`
        id,
        property_id,
        status,
        created_at,
        property:properties (id, address, city)
      `)
      .eq('renter_id', session.user.id)
      .order('created_at', { ascending: false })

    if (!error && data) {
      const leadsWithProp = data.filter((l: any) => l.property) as LeadThread[]

      // Fetch last message for each lead
      const leadIds = leadsWithProp.map((l) => l.id)
      if (leadIds.length > 0) {
        const { data: messages } = await supabase
          .from('messages')
          .select('lead_id, content, created_at')
          .in('lead_id', leadIds)
          .order('created_at', { ascending: false })

        const lastMsgByLead: Record<string, { content: string; created_at: string }> = {}
        messages?.forEach((m: any) => {
          if (!lastMsgByLead[m.lead_id]) {
            lastMsgByLead[m.lead_id] = { content: m.content, created_at: m.created_at }
          }
        })

        setThreads(
          leadsWithProp.map((l) => ({
            ...l,
            lastMessage: lastMsgByLead[l.id]?.content,
            lastMessageAt: lastMsgByLead[l.id]?.created_at,
          }))
        )
      } else {
        setThreads(leadsWithProp)
      }
    }
    setLoading(false)
  }, [session?.user.id, isDemo])

  useEffect(() => {
    fetchThreads()
  }, [fetchThreads])

  if (!role || role !== 'renter') return null

  if (activeLead && session) {
    return (
      <View style={{ flex: 1 }}>
        <TouchableOpacity style={styles.backButton} onPress={() => setActiveLead(null)}>
          <Text style={styles.backButtonText}>{t('chat.backButton')}</Text>
        </TouchableOpacity>
        <Text style={styles.chatHeader} numberOfLines={1}>
          {activeLead.property?.address}
        </Text>
        <ChatThread
          leadId={activeLead.id}
          currentUserId={session.user.id}
          onClose={() => setActiveLead(null)}
        />
      </View>
    )
  }

  if (isDemo) {
    return (
      <View style={styles.centered}>
        <MessageSquare size={64} color={COLORS.inkMuted} strokeWidth={1.5} />
        <Text style={styles.emptyTitle}>{t('chat.screenTitle')}</Text>
        <Text style={styles.emptySubtitle}>
          {t('chat.demoSubtitle')}
        </Text>
      </View>
    )
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    )
  }

  return (
    <View style={styles.mainWrapper}>
      <View style={styles.container}>
        <Text style={styles.screenTitle}>{t('chat.screenTitle')}</Text>
        <FlatList
          data={threads}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <EmptyState
              icon={<MessageSquare size={64} color={COLORS.inkMuted} strokeWidth={1.5} />}
              title={t('chat.emptyTitle')}
              description={t('chat.emptySubtitle')}
            />
          }
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={fetchThreads}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          contentContainerStyle={[
            styles.listContent,
            threads.length === 0 && styles.listEmpty,
          ]}
          renderItem={({ item }) => (
            <Card onPress={() => setActiveLead(item)} style={styles.threadCard}>
              <View style={styles.threadIconWrap}>
                <MessageSquare size={22} color={COLORS.primary} strokeWidth={2} />
              </View>
              <View style={styles.threadBody}>
                <Text style={styles.threadAddress} numberOfLines={1}>
                  {item.property?.address}
                </Text>
                <View style={styles.threadMeta}>
                  <MapPin size={12} color={COLORS.inkMuted} strokeWidth={2} />
                  <Text style={styles.threadCity}>{item.property?.city}</Text>
                </View>
                {item.lastMessage ? (
                  <Text style={styles.threadPreview} numberOfLines={1}>
                    {item.lastMessage}
                  </Text>
                ) : (
                  <Text style={styles.threadNoMessage}>{t('chat.noMessagesYet')}</Text>
                )}
              </View>
              <View style={styles.threadRight}>
                {item.lastMessageAt && (
                  <Text style={styles.threadTime}>
                    {formatDate(item.lastMessageAt, { month: 'short', day: 'numeric' })}
                  </Text>
                )}
                <StatusBadge domain="lead" value={item.status} />
              </View>
            </Card>
          )}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  mainWrapper: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: COLORS.page,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    backgroundColor: COLORS.surface,
    ...(IS_WEB
      ? {
          shadowColor: COLORS.inkStrong,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
        }
      : {}),
  },
  screenTitle: {
    ...TYPE.h1,
    color: COLORS.inkStrong,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.page,
    padding: SPACING.xl,
  },
  listContent: {
    padding: SPACING.md,
  },
  listEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyTitle: {
    ...TYPE.h2,
    color: COLORS.inkStrong,
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    ...TYPE.bodyMedium,
    color: COLORS.inkMuted,
    textAlign: 'center',
    maxWidth: 260,
  },
  threadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  threadIconWrap: {
    width: 44,
    height: 44,
    borderRadius: RADII.full,
    backgroundColor: COLORS.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  threadBody: {
    flex: 1,
  },
  threadAddress: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    marginBottom: 2,
  },
  threadMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginBottom: 4,
  },
  threadCity: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  threadPreview: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
  },
  threadNoMessage: {
    ...TYPE.caption,
    color: COLORS.inkMuted,
    fontStyle: 'italic',
  },
  threadRight: {
    marginLeft: SPACING.sm,
    alignItems: 'flex-end',
    gap: 4,
  },
  threadTime: {
    ...TYPE.micro,
    color: COLORS.inkMuted,
    ...NUMERIC,
  },
  backButton: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButtonText: {
    ...TYPE.bodyMedium,
    color: COLORS.primary,
  },
  chatHeader: {
    ...TYPE.h3,
    color: COLORS.inkStrong,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
})
