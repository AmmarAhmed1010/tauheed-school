import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Share, Text, View } from "react-native";
import { useSchool } from "../../state/SchoolProvider";
import { getAccounts, resetPassword, type SchoolAccount } from "../../services/api";
import { defaultPassword } from "../../services/phone";
import { Avatar, Button, ChoiceTabs, SearchField, StatTiles, s } from "../../ui/kit";
import { colors as C, space } from "../../ui/theme";
import { viewStyles } from "./SectionViews";

type Filter = "" | "Parent" | "Teacher" | "Staff";
const roleLabel = (role: string) => role === "Management" ? "School Admin" : role;

// The School Admin's list of logins: search a name, read out the number and password.
export function AccountsView() {
  const { withToken, snapshot } = useSchool();
  const [accounts, setAccounts] = useState<SchoolAccount[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("");
  const [busy, setBusy] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    withToken(getAccounts).then(result => { if (live) { setAccounts(result.accounts); setError(""); } })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : "Could not load accounts."); });
    return () => { live = false; };
  }, [withToken, attempt]);
  const load = () => { setError(""); setAccounts(null); setAttempt(n => n + 1); };
  const data = snapshot?.data;
  const children = useCallback((account: SchoolAccount) => account.student_ids
    .map(id => data?.students.find(x => x.id === id)?.name).filter(Boolean).join(", "), [data]);
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase(), digits = needle.replace(/\D/g, "");
    return (accounts || []).filter(account => {
      if (filter === "Staff" ? !["Management", "IT"].includes(account.role) : filter && account.role !== filter) return false;
      if (!needle) return true;
      const teacher = account.person_id ? data?.teachers.find(t => t.id === account.person_id)?.name || "" : "";
      return [account.name, account.email, teacher, children(account)].some(text => text.toLowerCase().includes(needle)) ||
        (digits.length >= 3 && account.phone.replace(/\D/g, "").includes(digits.replace(/^92/, "0")));
    });
  }, [accounts, search, filter, data, children]);
  async function reset(account: SchoolAccount) {
    setBusy(account.user_id);
    try {
      const result = await withToken(token => resetPassword(token, account.user_id));
      setAccounts(list => (list || []).map(item => item.user_id === account.user_id
        ? { ...item, password: result.password, passwordSource: "default" } : item));
    } catch (e) { Alert.alert("Password not reset", e instanceof Error ? e.message : "Please try again."); }
    finally { setBusy(""); }
  }
  function share(account: SchoolAccount) {
    void Share.share({ message: `Tauheed School login for ${account.name}\nMobile number: ${account.phone || account.email}\nPassword: ${account.password}` });
  }
  if (error) return <View style={{ gap: space.md }}><Text style={s.error}>{error}</Text><Button secondary label="Try again" onPress={load} /></View>;
  if (!accounts) return <ActivityIndicator color={C.primary} size="large" />;
  return <View style={{ gap: space.lg }}>
    <StatTiles items={[
      { label: "Parents", value: accounts.filter(a => a.role === "Parent").length, icon: "people-outline" },
      { label: "Teachers", value: accounts.filter(a => a.role === "Teacher").length, icon: "school-outline" },
      { label: "Changed by holder", value: accounts.filter(a => a.passwordSource === "changed").length, icon: "lock-closed-outline" }]} />
    <SearchField value={search} onChangeText={setSearch} placeholder="Search a name, child or number" />
    <ChoiceTabs value={filter} onChange={setFilter}
      options={[{ id: "", name: "All" }, { id: "Parent", name: "Parents" }, { id: "Teacher", name: "Teachers" }, { id: "Staff", name: "Staff" }]} />
    <Text style={s.small}>{shown.length} {shown.length === 1 ? "account" : "accounts"}</Text>
    {shown.map(account => {
      const kids = children(account);
      return <View key={account.user_id} style={[s.card, { gap: space.sm }]}>
        <View style={s.row}><Avatar name={account.name || account.email || "?"} />
          <View style={{ flex: 1, gap: 2 }}><Text style={s.label}>{account.name || account.email}</Text>
            <Text style={s.small}>{roleLabel(account.role)}{kids ? " · " + kids : ""}</Text></View></View>
        <View style={viewStyles.recordGroup}>
          <Text selectable style={[s.subtitle, { padding: space.md }]}>{account.phone ? "Mobile number" : "Email"}: <Text style={s.label}>{account.phone || account.email || "—"}</Text></Text>
          <Text selectable style={[s.subtitle, { padding: space.md, paddingTop: 0 }]}>Password: <Text style={s.label}>
            {account.password || (account.passwordSource === "changed" ? "Changed by the account holder" : "Not known")}</Text></Text>
        </View>
        <View style={{ flexDirection: "row", gap: space.sm }}>
          {!!account.password && <View style={{ flex: 1 }}><Button secondary icon="share-outline" label="Share" onPress={() => share(account)} /></View>}
          {account.role !== "Management" && <View style={{ flex: 1 }}><Button secondary icon="refresh-outline" busy={busy === account.user_id}
            label={"Reset to " + defaultPassword(account.name)} onPress={() => Alert.alert("Reset password?",
              `${account.name}'s password becomes ${defaultPassword(account.name)}.`,
              [{ text: "Cancel", style: "cancel" }, { text: "Reset", onPress: () => { void reset(account); } }])} /></View>}
        </View>
      </View>;
    })}
    {!shown.length && <Text style={s.subtitle}>No accounts match. New parent and teacher logins are made when you add a student or a teacher.</Text>}
  </View>;
}
