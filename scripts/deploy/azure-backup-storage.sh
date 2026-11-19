# Off-server backups for Deftar: paste this whole block into Azure Cloud Shell (Bash) at https://shell.azure.com
# It creates a private storage container in the same resource group (separate from the VM), deletes backups older
# than 30 days, and installs a WRITE-ONLY upload key directly on the VM (the key never leaves Azure / the server).
set -e  # stops on the first error; run it as one block
RG=dafter-spaincentral; LOC=spaincentral; VM=dafter
SA=deftarbak$(date +%y%m%d)$RANDOM
az provider register -n Microsoft.Storage --wait -o none
az storage account create -n "$SA" -g "$RG" -l "$LOC" --sku Standard_LRS --kind StorageV2 --access-tier Hot \
  --min-tls-version TLS1_2 --allow-blob-public-access false --https-only true -o none
KEY=$(az storage account keys list -n "$SA" -g "$RG" --query "[0].value" -o tsv)
az storage container create -n backups --account-name "$SA" --account-key "$KEY" --public-access off -o none
az storage account management-policy create -n "$SA" -g "$RG" -o none --policy \
  '{"rules":[{"enabled":true,"name":"expire-after-30-days","type":"Lifecycle","definition":{"actions":{"baseBlob":{"delete":{"daysAfterModificationGreaterThan":30}}},"filters":{"blobTypes":["blockBlob"]}}}]}'
# create + write only: the server can add backups but can't read, list or delete them
SAS=$(az storage container generate-sas -n backups --account-name "$SA" --account-key "$KEY" --permissions cw \
  --expiry "$(date -u -d '+1 year' +%Y-%m-%dT%H:%MZ)" --https-only -o tsv)
az vm run-command invoke -g "$RG" -n "$VM" --command-id RunShellScript --query "value[0].message" -o tsv --scripts \
  "umask 077; printf 'BLOB_CONTAINER_URL=%s\nBLOB_SAS=%s\n' 'https://$SA.blob.core.windows.net/backups' '$SAS' > /etc/dafter/backup.env; /usr/local/bin/dafter-backup | tail -3"
unset KEY SAS
echo "DONE - storage account: $SA (container: backups)"
