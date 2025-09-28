(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-MODEL-HASH u101)
(define-constant ERR-INVALID-METADATA u102)
(define-constant ERR-INVALID-DATA-REFERENCE u103)
(define-constant ERR-INVALID-REGION u104)
(define-constant ERR-INVALID-TIMEFRAME u105)
(define-constant ERR-MODEL-ALREADY-EXISTS u106)
(define-constant ERR-MODEL-NOT-FOUND u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-EPIDEMIC-TYPE u110)
(define-constant ERR-INVALID-CONFIDENCE-LEVEL u111)
(define-constant ERR-MODEL-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-MODELS-EXCEEDED u114)
(define-constant ERR-INVALID-PREDICTION-TYPE u115)
(define-constant ERR-INVALID-ACCURACY-THRESHOLD u116)
(define-constant ERR-INVALID-STAKE-REQUIREMENT u117)
(define-constant ERR-INVALID-DESCRIPTION u118)
(define-constant ERR-INVALID-VERSION u119)
(define-constant ERR-INVALID-STATUS u120)

(define-data-var next-model-id uint u0)
(define-data-var max-models uint u10000)
(define-data-var submission-fee uint u500)
(define-data-var authority-contract (optional principal) none)

(define-map models
  uint
  {
    owner: principal,
    model-hash: (buff 32),
    metadata: (string-utf8 256),
    data-reference: (buff 32),
    timestamp: uint,
    region: (string-utf8 100),
    timeframe: uint,
    epidemic-type: (string-utf8 50),
    confidence-level: uint,
    prediction-type: (string-utf8 50),
    accuracy-threshold: uint,
    stake-requirement: uint,
    description: (string-utf8 512),
    version: uint,
    status: bool
  }
)

(define-map models-by-hash
  (buff 32)
  uint)

(define-map model-updates
  uint
  {
    update-metadata: (string-utf8 256),
    update-timestamp: uint,
    updater: principal,
    update-version: uint
  }
)

(define-read-only (get-model (id uint))
  (map-get? models id)
)

(define-read-only (get-model-updates (id uint))
  (map-get? model-updates id)
)

(define-read-only (is-model-registered (hash (buff 32)))
  (is-some (map-get? models-by-hash hash))
)

(define-private (validate-model-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-MODEL-HASH))
)

(define-private (validate-metadata (meta (string-utf8 256)))
  (if (and (> (len meta) u0) (<= (len meta) u256))
      (ok true)
      (err ERR-INVALID-METADATA))
)

(define-private (validate-data-reference (ref (buff 32)))
  (if (is-eq (len ref) u32)
      (ok true)
      (err ERR-INVALID-DATA-REFERENCE))
)

(define-private (validate-region (reg (string-utf8 100)))
  (if (and (> (len reg) u0) (<= (len reg) u100))
      (ok true)
      (err ERR-INVALID-REGION))
)

(define-private (validate-timeframe (tf uint))
  (if (> tf u0)
      (ok true)
      (err ERR-INVALID-TIMEFRAME))
)

(define-private (validate-epidemic-type (etype (string-utf8 50)))
  (if (or (is-eq etype "viral") (is-eq etype "bacterial") (is-eq etype "pandemic"))
      (ok true)
      (err ERR-INVALID-EPIDEMIC-TYPE))
)

(define-private (validate-confidence-level (level uint))
  (if (and (>= level u0) (<= level u100))
      (ok true)
      (err ERR-INVALID-CONFIDENCE-LEVEL))
)

(define-private (validate-prediction-type (ptype (string-utf8 50)))
  (if (or (is-eq ptype "outbreak") (is-eq ptype "spread") (is-eq ptype "mortality"))
      (ok true)
      (err ERR-INVALID-PREDICTION-TYPE))
)

(define-private (validate-accuracy-threshold (thresh uint))
  (if (and (>= thresh u0) (<= thresh u100))
      (ok true)
      (err ERR-INVALID-ACCURACY-THRESHOLD))
)

(define-private (validate-stake-requirement (stake uint))
  (if (>= stake u0)
      (ok true)
      (err ERR-INVALID-STAKE-REQUIREMENT))
)

(define-private (validate-description (desc (string-utf8 512)))
  (if (and (> (len desc) u0) (<= (len desc) u512))
      (ok true)
      (err ERR-INVALID-DESCRIPTION))
)

(define-private (validate-version (ver uint))
  (if (> ver u0)
      (ok true)
      (err ERR-INVALID-VERSION))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-models (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-models new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (submit-model
  (model-hash (buff 32))
  (metadata (string-utf8 256))
  (data-reference (buff 32))
  (region (string-utf8 100))
  (timeframe uint)
  (epidemic-type (string-utf8 50))
  (confidence-level uint)
  (prediction-type (string-utf8 50))
  (accuracy-threshold uint)
  (stake-requirement uint)
  (description (string-utf8 512))
  (version uint)
)
  (let (
        (next-id (var-get next-model-id))
        (current-max (var-get max-models))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-MODELS-EXCEEDED))
    (try! (validate-model-hash model-hash))
    (try! (validate-metadata metadata))
    (try! (validate-data-reference data-reference))
    (try! (validate-region region))
    (try! (validate-timeframe timeframe))
    (try! (validate-epidemic-type epidemic-type))
    (try! (validate-confidence-level confidence-level))
    (try! (validate-prediction-type prediction-type))
    (try! (validate-accuracy-threshold accuracy-threshold))
    (try! (validate-stake-requirement stake-requirement))
    (try! (validate-description description))
    (try! (validate-version version))
    (asserts! (is-none (map-get? models-by-hash model-hash)) (err ERR-MODEL-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set models next-id
      {
        owner: tx-sender,
        model-hash: model-hash,
        metadata: metadata,
        data-reference: data-reference,
        timestamp: block-height,
        region: region,
        timeframe: timeframe,
        epidemic-type: epidemic-type,
        confidence-level: confidence-level,
        prediction-type: prediction-type,
        accuracy-threshold: accuracy-threshold,
        stake-requirement: stake-requirement,
        description: description,
        version: version,
        status: true
      }
    )
    (map-set models-by-hash model-hash next-id)
    (var-set next-model-id (+ next-id u1))
    (print { event: "model-submitted", id: next-id })
    (ok next-id)
  )
)

(define-public (update-model
  (model-id uint)
  (update-metadata (string-utf8 256))
  (update-version uint)
)
  (let ((model (map-get? models model-id)))
    (match model
      m
        (begin
          (asserts! (is-eq (get owner m) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-metadata update-metadata))
          (try! (validate-version update-version))
          (map-set models model-id
            {
              owner: (get owner m),
              model-hash: (get model-hash m),
              metadata: update-metadata,
              data-reference: (get data-reference m),
              timestamp: block-height,
              region: (get region m),
              timeframe: (get timeframe m),
              epidemic-type: (get epidemic-type m),
              confidence-level: (get confidence-level m),
              prediction-type: (get prediction-type m),
              accuracy-threshold: (get accuracy-threshold m),
              stake-requirement: (get stake-requirement m),
              description: (get description m),
              version: update-version,
              status: (get status m)
            }
          )
          (map-set model-updates model-id
            {
              update-metadata: update-metadata,
              update-timestamp: block-height,
              updater: tx-sender,
              update-version: update-version
            }
          )
          (print { event: "model-updated", id: model-id })
          (ok true)
        )
      (err ERR-MODEL-NOT-FOUND)
    )
  )
)

(define-public (get-model-count)
  (ok (var-get next-model-id))
)

(define-public (check-model-existence (hash (buff 32)))
  (ok (is-model-registered hash))
)