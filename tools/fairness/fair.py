import hmac, hashlib
def fair_ints(server, client, nonce, moduli):
    out=[]; cur=0; off=32; blk=b''
    for m in moduli:
        lim=(2**32//m)*m
        while True:
            if off>=32:
                blk=hmac.new(server.encode(), f"{client}:{nonce}:{cur}".encode(), hashlib.sha256).digest(); cur+=1; off=0
            u=int.from_bytes(blk[off:off+4],'big'); off+=4
            if u<lim: break
        out.append(u%m)
    return out
