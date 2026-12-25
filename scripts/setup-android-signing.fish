#!/usr/bin/env -S fish --no-config
# Without anyone's own fish settings: one that wraps `exit` made this run on and overwrite a good key.
# Make the key that release APKs are signed with, once. If there is one already it is kept, because
# Android refuses to update an app signed with another. --force throws it away and starts over.

set -l root (builtin realpath (dirname (status filename))/..)
set -l signing_dir "$root/scripts/android-signing"
set -l keystore "$signing_dir/tractatus-release.keystore"
set -l props "$signing_dir/keystore.properties"

mkdir -p $signing_dir

set -l force_regen 0
if contains -- --force $argv; or contains -- -f $argv
    set force_regen 1
end

if test $force_regen -eq 0; and test -f $keystore -a -f $props
    echo "Release keystore already exists at $keystore"
    echo "Using existing key (same signature for app updates)."
    exit 0
end

if test $force_regen -eq 1
    echo "Forcing new signing key (deleting existing)..."
    rm -f $keystore $props
else
    echo "No existing release keystore found — generating a new one."
end

# Only this machine needs to know it, and it is kept beside the key, out of git.
set -l store_pass (openssl rand -hex 24)
set -l key_pass $store_pass
set -l alias tractatus-release

keytool -genkeypair -v \
    -keystore $keystore \
    -alias $alias \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass $store_pass \
    -keypass $key_pass \
    -dname "CN=Tractatus, OU=Mobile, O=Tractatus, L=Unknown, ST=Unknown, C=XX"

printf '%s\n' \
    "storeFile=tractatus-release.keystore" \
    "storePassword=$store_pass" \
    "keyAlias=$alias" \
    "keyPassword=$key_pass" \
    > $props

echo "Created release keystore:"
echo "  $keystore"
echo "  $props"
echo ""
echo "Back up the keystore and keystore.properties — Android requires the same signing key for app updates."
