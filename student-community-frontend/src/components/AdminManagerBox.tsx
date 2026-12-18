import { useEffect, useMemo, useState } from "react";
import {
  canManageTarget,
  fetchAdminMembers,
  manageTargetAdmin,
  type AdminMemberSummary,
  type AuthUser,
} from "../lib/api";

type AdminManagerBoxProps = {
  targetType: "college" | "community";
  targetName: string;
  currentUser?: AuthUser | null;
  isGuest?: boolean;
  onUserUpdated?: (user: AuthUser) => void;
  onAdminsChanged?: () => void;
};

function AdminManagerBox({
  targetType,
  targetName,
  currentUser,
  isGuest = false,
  onUserUpdated,
  onAdminsChanged,
}: AdminManagerBoxProps) {
  const [members, setMembers] = useState<AdminMemberSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const canManage = !isGuest && canManageTarget(currentUser, targetType, targetName);

  const loadMembers = () => {
    fetchAdminMembers()
      .then(setMembers)
      .catch(() => setMembers([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    fetchAdminMembers()
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch(() => {
        if (active) setMembers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetName, targetType]);

  const isMemberAdminHere = (member: AdminMemberSummary) => {
    if (member.isSuperAdmin) return true;
    return targetType === "college"
      ? member.adminColleges.includes(targetName)
      : member.adminCommunities.includes(targetName);
  };

  const filteredMembers = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = members.filter((m) => {
      if (!term) return true;
      return (
        m.name.toLowerCase().includes(term) ||
        m.username.toLowerCase().includes(term) ||
        m.email.toLowerCase().includes(term)
      );
    });
    // Sort current admins first, just like WhatsApp Group Admin settings
    return [...list].sort((a, b) => Number(isMemberAdminHere(b)) - Number(isMemberAdminHere(a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [members, search, targetName, targetType]);

  const handleToggleAdmin = async (member: AdminMemberSummary) => {
    if (!canManage) return;
    const currentlyAdmin =
      targetType === "college"
        ? member.adminColleges.includes(targetName)
        : member.adminCommunities.includes(targetName);
    const action = currentlyAdmin ? "remove" : "add";

    setBusyEmail(member.email);
    setStatusMsg(null);
    try {
      const updated = await manageTargetAdmin({
        targetType,
        targetName,
        userEmail: member.email,
        action,
      });
      if (currentUser && updated.email === currentUser.email) {
        onUserUpdated?.(updated);
      }
      loadMembers();
      onAdminsChanged?.();
      setStatusMsg({
        type: "success",
        text:
          action === "add"
            ? `${member.name} is now an admin of ${targetName}.`
            : `${member.name} removed from ${targetName} admins.`,
      });
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Could not update admin.",
      });
    } finally {
      setBusyEmail(null);
    }
  };

  const currentAdminsCount = members.filter(isMemberAdminHere).length;

  return (
    <section className="wp-card" style={{ marginBottom: "20px" }}>
      <div className="wp-meta-row" style={{ marginBottom: "10px", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0 }}>
            👑 {targetType === "college" ? "College" : "Community"} Admin Settings
          </h3>
          <p style={{ margin: "4px 0 0" }}>
            {canManage
              ? `Manage who can upload files, post announcements, and approve requests for ${targetName}.`
              : `Admins managing ${targetName}. Only Super Admin or existing admins here can change admins.`}
          </p>
        </div>
        <span className="wp-badge">{currentAdminsCount} Admins</span>
      </div>

      {statusMsg && (
        <div className={`wp-notice ${statusMsg.type}`} style={{ marginBottom: "12px" }}>
          {statusMsg.text}
        </div>
      )}

      <div className="wp-search" style={{ marginBottom: "12px" }}>
        <span>⌕</span>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search registered members by name or email..."
        />
      </div>

      {loading ? (
        <p style={{ margin: 0 }}>Loading members...</p>
      ) : filteredMembers.length === 0 ? (
        <p style={{ margin: 0 }}>No matching members found.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "320px", overflowY: "auto" }}>
          {filteredMembers.map((member) => {
            const adminHere = isMemberAdminHere(member);
            return (
              <div
                key={member.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "10px 12px",
                  borderRadius: "12px",
                  background: "var(--sc-surface-alt)",
                  border: "1px solid var(--sc-border)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                  <span
                    className="wp-badge"
                    style={{ width: "34px", height: "34px", justifyContent: "center", padding: 0, flexShrink: 0 }}
                  >
                    {member.initials}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ color: "var(--sc-text)", display: "block", fontSize: "14px" }}>
                      {member.name}
                    </strong>
                    <small style={{ color: "var(--sc-text-muted)", fontSize: "12px" }}>
                      @{member.username} · {member.email}
                    </small>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                  {member.isSuperAdmin ? (
                    <span className="wp-badge">👑 Super Admin (All)</span>
                  ) : adminHere ? (
                    <span className="wp-badge">
                      ✓ {targetType === "college" ? "College Admin" : "Group Admin"}
                    </span>
                  ) : null}

                  {canManage && !member.isSuperAdmin && (
                    <button
                      type="button"
                      className={adminHere ? "wp-secondary-btn" : "wp-primary-btn"}
                      disabled={busyEmail === member.email}
                      onClick={() => handleToggleAdmin(member)}
                    >
                      {busyEmail === member.email
                        ? "Saving..."
                        : adminHere
                          ? "Remove Admin"
                          : "Make Admin"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default AdminManagerBox;
