# The catalog lives in the repo, not in Azure

Each photo needs its own link with its own preview picture, and link previews only read plain HTML. Keeping the catalog in the repo lets the build write one real page per photo with no server, gives every edit a history, and removes any need to list the storage container.

## Considered Options

- **Catalog in Azure, read at runtime:** new photos appear without a push, but links would all share one preview and the first photo would wait on an extra request.
- **An upload page with sign-in:** works from a phone, but needs a server, a login and stored secrets for an audience of one.

## Consequences

A new photo goes live on push, about as long as one deploy after publishing.
