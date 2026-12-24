# 01: Repo and storage

**What to build:** The places everything else lives. The planning docs are in a public GitHub repo, web-ready pictures have a home anyone can open but nobody can list, and the first 20 Photos sit safely among the Originals.

**Spec:** [Security and privacy](../../spec.md#quality-bars), [ADR 0003](../../adr/0003-private-originals-public-renditions.md)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Owner:** an Azure container named `originals` exists in the storage account, with its access level set to Private.
- [ ] A git repo on `main`, ignoring environment files, editor and system files, build output, and unpublished import work.
- [ ] Every file is scanned for keys, tokens, passwords and personal details before the first push.
- [ ] The public GitHub repo `hypnagogic` exists and holds the planning docs.
- [ ] A container named `photos` exists, where a file can be opened by its link and the contents can't be listed.
- [ ] The first 20 Photos are copied from `sa1` into `originals`. All 20 match byte for byte, and `sa1` is unchanged.
- [ ] Checked while signed out of Azure: `originals` refuses both listing and opening a file; `photos` refuses listing and opens a test file, which is then removed.
