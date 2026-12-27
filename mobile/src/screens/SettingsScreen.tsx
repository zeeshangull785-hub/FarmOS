import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { ManagedUser, Paginated } from '../types';

interface InvitationItem {
  id: number;
  email: string;
  role: 'staff' | 'doctor';
  code: string;
  accepted_at: string | null;
  expires_at: string;
}

interface EditRequestItem {
  id: number;
  module: string;
  record_id: number;
  reason: string;
  status: string;
  requester?: { id: number; name: string; username: string };
}

export default function SettingsScreen() {
  const { theme, toggle } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [editRequests, setEditRequests] = useState<EditRequestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'staff' | 'doctor'>('staff');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'staff' | 'doctor'>('staff');
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === 'admin';

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [uRes, iRes, eRes] = await Promise.all([
        api<{ users: ManagedUser[] }>('/admin/users'),
        api<Paginated<InvitationItem>>('/invitations?per_page=20'),
        api<Paginated<EditRequestItem>>('/edit-requests?status=pending&per_page=20'),
      ]);
      setUsers(uRes.users);
      setInvitations(iRes.items);
      setEditRequests(eRes.items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load admin settings.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  const sendInvite = async () => {
    if (!inviteEmail.includes('@')) return setError('Enter a valid email address for invitation.');
    setSaving(true);
    setError(null);
    try {
      const created = await api<InvitationItem>('/invitations', {
        method: 'POST',
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      setNotice(`Invitation sent to ${created.email} · Code: ${created.code}`);
      setInviteEmail('');
      setShowInvite(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to send invitation.');
    } finally {
      setSaving(false);
    }
  };

  const reviewEditRequest = async (id: number, approve: boolean) => {
    try {
      await api(`/edit-requests/${id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', body: {} });
      setNotice(approve ? 'Edit request approved.' : 'Edit request rejected.');
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to review edit request.');
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const createUser = async () => {
    if (!name.trim() || !username.trim() || !email.trim()) {
      return setError('Name, username and email are required.');
    }
    if (password && password.length < 6) {
      return setError('Temporary password must be at least 6 characters (or leave empty to auto-generate).');
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api<ManagedUser & { temporary_password?: string }>('/admin/users', {
        method: 'POST',
        body: {
          name: name.trim(),
          username: username.trim(),
          email: email.trim(),
          ...(password ? { password } : {}),
          role,
        },
      });
      setNotice(
        created.temporary_password
          ? `${role.toUpperCase()} created! Share -> Username: ${created.username} · Temp Password: ${created.temporary_password} (they will set their own password on first login).`
          : 'Account created.',
      );
      setName('');
      setUsername('');
      setEmail('');
      setPassword('');
      setShowCreate(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create user.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (u: ManagedUser) => {
    try {
      await api(`/admin/users/${u.id}/status`, { method: 'PUT', body: { is_active: !u.is_active } });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update status.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      <Card>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{user?.name}</Text>
        <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>
          @{user?.username} · Role: {user?.role?.toUpperCase()}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <Button title={theme.mode === 'dark' ? 'Light Theme' : 'Dark Theme'} variant="ghost" onPress={toggle} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="Logout"
              variant="danger"
              onPress={() => nav.navigate('Logout')}
            />
          </View>
        </View>
      </Card>

      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}
      {notice ? <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700' }}>{notice}</Text> : null}

      {isAdmin ? (
        <>
          {/* Pending Staff Edit Approval Requests */}
          {editRequests.length > 0 ? (
            <Card style={{ borderColor: theme.warning }}>
              <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
                Pending Edit Requests ({editRequests.length})
              </Text>
              {editRequests.map((er) => (
                <View key={er.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                    {er.requester?.name ?? 'Staff'} · {er.module} #{er.record_id}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 3 }}>Reason: {er.reason}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Button title="Approve" onPress={() => reviewEditRequest(er.id, true)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button title="Reject" variant="danger" onPress={() => reviewEditRequest(er.id, false)} />
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          {/* Invite Staff / Doctor */}
          <Button
            title={showInvite ? 'Close Invitation Form' : '+ Invite Staff / Doctor'}
            variant="ghost"
            onPress={() => setShowInvite((v) => !v)}
          />
          {showInvite ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
                {(['staff', 'doctor'] as const).map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setInviteRole(r)}
                    style={[
                      s.chip,
                      { backgroundColor: inviteRole === r ? theme.accent : theme.surfaceAlt, borderColor: inviteRole === r ? theme.accent : theme.border },
                    ]}
                  >
                    <Text style={{ color: inviteRole === r ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{r}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label="Invitee Email *" value={inviteEmail} onChangeText={setInviteEmail} autoCapitalize="none" keyboardType="email-address" placeholder="staff@farm.com" />
              <Button title="Send Invitation Code" loading={saving} onPress={sendInvite} />
            </Card>
          ) : null}

          {invitations.length > 0 ? (
            <Card>
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14, marginBottom: 6 }}>Invitations</Text>
              {invitations.slice(0, 5).map((inv) => (
                <View key={inv.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                    {inv.email} ({inv.role})
                  </Text>
                  <Text style={{ color: inv.accepted_at ? theme.textMuted : theme.accent, fontSize: 12 }}>
                    Code: {inv.code} · {inv.accepted_at ? 'Accepted' : 'Pending'}
                  </Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Button title={showCreate ? 'Close User Form' : '+ Create Staff / Doctor Account'} onPress={() => setShowCreate((v) => !v)} />
          {showCreate ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
                {(['staff', 'doctor'] as const).map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setRole(r)}
                    style={[
                      s.chip,
                      { backgroundColor: role === r ? theme.accent : theme.surfaceAlt, borderColor: role === r ? theme.accent : theme.border },
                    ]}
                  >
                    <Text style={{ color: role === r ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{r}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label="Full Name *" value={name} onChangeText={setName} />
              <Field label="Username *" value={username} onChangeText={setUsername} autoCapitalize="none" />
              <Field label="Email *" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
              <Field
                label="Temporary Password (optional — auto-generated if blank)"
                value={password}
                onChangeText={setPassword}
                placeholder="Leave blank to auto-generate"
                secureTextEntry
              />
              <Button title="Create Account" loading={saving} onPress={createUser} />
            </Card>
          ) : null}

          <Card>
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 10 }}>Farm Users ({users.length})</Text>
            {users.map((u) => (
              <View key={u.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    {u.name} ({u.role})
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    @{u.username} · {u.is_active ? 'Active' : 'Disabled'}
                  </Text>
                </View>
                {u.id !== user?.id ? (
                  <Pressable onPress={() => toggleStatus(u)} style={[s.chip, { borderColor: theme.border }]}>
                    <Text style={{ color: u.is_active ? theme.danger : theme.accent, fontWeight: '700', fontSize: 12 }}>
                      {u.is_active ? 'Disable' : 'Enable'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1 },
});
