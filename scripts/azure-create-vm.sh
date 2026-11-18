#!/bin/bash
# Allowed regions for this student subscription. Tries the free sizes; prints Azure's real error (the CLI hides it).
KEY='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIO8EGgNQ9kMBJoqWQ3D5PuKGJftAAxXFDGm2vZBnd7Mb dafter-oracle-server'
az group delete -n dafter-rg --yes -o none 2>/dev/null
for L in spaincentral italynorth germanywestcentral belgiumcentral austriaeast; do
  RG=dafter-$L
  az group create -n $RG -l $L -o none || continue
  for S in Standard_B1s Standard_B2ats_v2 Standard_B2pts_v2; do
    IMG=Canonical:ubuntu-24_04-lts:server:latest
    [ $S = Standard_B2pts_v2 ] && IMG=Canonical:ubuntu-24_04-lts:server-arm64:latest
    echo "trying $S in $L ..."
    az vm create -g $RG -n dafter -l $L --image $IMG --size $S --admin-username azureuser --ssh-key-values "$KEY" \
      --public-ip-sku Standard --public-ip-address-dns-name deftar-aui --os-disk-size-gb 64 --storage-sku Premium_LRS \
      --nsg-rule SSH --debug > /tmp/dbg.txt 2>&1
    if az vm show -g $RG -n dafter --query provisioningState -o tsv 2>/dev/null | grep -q Succeeded; then
      az vm open-port -g $RG -n dafter --port 80,443 --priority 900 -o none 2>/dev/null; echo "ports 80/443 open"
      echo "CREATED $S in $L"; az vm show -d -g $RG -n dafter --query "[publicIps,fqdns]" -o tsv; exit 0
    fi
    echo "  no: $(grep -oE 'Exception Details:[^.]{0,220}' /tmp/dbg.txt | head -1)"
    az vm delete -g $RG -n dafter --yes -o none 2>/dev/null
  done
  az group delete -n $RG --yes --no-wait -o none
done
echo "FAILED everywhere"
