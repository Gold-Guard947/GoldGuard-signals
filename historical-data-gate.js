/* GoldGuard Historical Data Preflight Gate V1.1
 * Rejects unverified source semantics before any historical replay.
 * Does not fetch, repair, infer, or fabricate market data.
 */
(function(root){
  "use strict";
  const finite=x=>typeof x==="number"&&Number.isFinite(x);
  const positive=x=>finite(x)&&x>0;
  const invalid=reason=>({valid:false,status:"BLOCKED",version:"1.1",mode:"HISTORICAL DATA PREFLIGHT ONLY",reason});
  const intervals={H1:3600000,M15:900000,M5:300000};
  function validate(manifest,datasets,spec){
    const adapter=root.GoldGuardDataAdapter;
    const validator=root.GoldGuardHistoricalDataValidatorV20;
    const specApi=root.GoldGuardInstrumentSpec;
    if(!adapter||typeof adapter.convertCandles!=="function")return invalid("Data adapter is not loaded");
    if(!validator||typeof validator.validate!=="function")return invalid("Historical data validator V2.0 is not loaded");
    if(!specApi||typeof specApi.validate!=="function")return invalid("Instrument specification validator is not loaded");
    const checkedSpec=specApi.validate(spec);
    if(!checkedSpec.valid)return invalid("Instrument specification: "+checkedSpec.reason);
    if(!manifest||typeof manifest!=="object")return invalid("Source manifest is required");
    const required=["provider","sourceFeed","symbol","sourceUrl","documentationUrl","sourceTimezone","normalizedTimezone","timestampSemantics","timestampConversionMethod","priceBasis","spreadUnit","rawDataSha256","rawDataSha256Actual","retrievedAt"];
    for(const key of required)if(typeof manifest[key]!=="string"||!manifest[key].trim())return invalid("Missing source manifest field: "+key);
    if(manifest.symbol!==spec.symbol)return invalid("Dataset symbol does not match verified instrument specification");
    if(manifest.normalizedTimezone!=="UTC")return invalid("All timestamps must be normalized to UTC before replay");
    if(manifest.timezoneConversionVerified!==true)return invalid("Provider timezone and daylight-saving conversion must be independently verified");
    if(manifest.timestampSemantics!=="CANDLE_OPEN")return invalid("Timestamp semantics must be verified candle-open time");
    if(manifest.priceBasis!=="BID")return invalid("Historical OHLC price basis must be verified Bid");
    if(manifest.spreadUnit!=="POINTS")return invalid("Historical M5 spread unit must be explicitly verified as broker points");
    if(!positive(manifest.spreadPointSize)||manifest.spreadPointSize!==spec.pointSize)return invalid("Spread point-size conversion does not match the verified instrument specification");
    if(!/^https:\/\//i.test(manifest.sourceUrl)||!/^https:\/\//i.test(manifest.documentationUrl))return invalid("Source and documentation URLs must be HTTPS references");
    if(!/^[a-f0-9]{64}$/i.test(manifest.rawDataSha256))return invalid("Expected raw dataset SHA-256 fingerprint is required");
    if(!/^[a-f0-9]{64}$/i.test(manifest.rawDataSha256Actual))return invalid("Actual raw dataset SHA-256 from byte-level verification is required");
    if(manifest.rawDataSha256Actual.toLowerCase()!==manifest.rawDataSha256.toLowerCase())return invalid("Raw dataset SHA-256 verification failed: actual bytes do not match the expected fingerprint");
    if(!Number.isFinite(Date.parse(manifest.retrievedAt)))return invalid("Dataset retrieval timestamp is invalid");
    if(!datasets||typeof datasets!=="object")return invalid("H1, M15 and M5 datasets are required");
    const normalized={},coverage={};
    for(const tf of ["H1","M15","M5"]){
      if(!Array.isArray(datasets[tf])||datasets[tf].length===0)return invalid(tf+" dataset is missing or empty");
      const converted=adapter.convertCandles(datasets[tf]);
      if(!converted.valid)return invalid(tf+" adapter validation: "+converted.reason);
      const rows=converted.candles;
      if(tf==="M5"){
        for(let i=0;i<rows.length;i++)if(!finite(rows[i].spread)||rows[i].spread<0)return invalid("M5 historical spread missing or invalid at index "+i);
      }
      const validationRows=rows.map(c=>({timestampMs:c.timestampMs,open:c.open,high:c.high,low:c.low,close:c.close,spread:c.spread,tickVolume:c.tickVolume}));
      const result=validator.validate(validationRows,tf,{
        timezone:"UTC",weekend:{enabled:false,fridayCloseHour:22,sundayOpenHour:22},
        marketClosures:[],requireSpread:tf==="M5",requireTickVolume:false,
        checkGaps:false,checkAlignment:true,alignmentOffsetMs:0
      });
      if(!result.valid||!result.complete)return invalid(tf+" structural validation failed: "+(result.errors||[]).join(" "));
      coverage[tf]={firstTimestampMs:rows[0].timestampMs,lastTimestampMs:rows[rows.length-1].timestampMs,candleCount:rows.length};
      normalized[tf]=datasets[tf];
    }
    const start=Math.max(coverage.H1.firstTimestampMs,coverage.M15.firstTimestampMs,coverage.M5.firstTimestampMs);
    const end=Math.min(
      coverage.H1.lastTimestampMs+intervals.H1,
      coverage.M15.lastTimestampMs+intervals.M15,
      coverage.M5.lastTimestampMs+intervals.M5
    );
    if(end<=start)return invalid("H1, M15 and M5 datasets do not share a common time interval");
    return{
      valid:true,status:"PASS",version:"1.1",mode:"HISTORICAL DATA PREFLIGHT ONLY",
      symbol:manifest.symbol,provider:manifest.provider,sourceFeed:manifest.sourceFeed,
      priceBasis:"BID",normalizedTimezone:"UTC",timestampSemantics:"CANDLE_OPEN",
      spreadUnit:"POINTS",spreadPointSize:manifest.spreadPointSize,
      rawDataSha256:manifest.rawDataSha256.toLowerCase(),rawDataFingerprintStatus:"PASS_RECORDED_BYTE_LEVEL_MATCH",coverage:coverage,
      commonCoverage:{startTimestampMs:start,endTimestampMs:end},
      datasets:normalized,
      warnings:["Gap inspection is not performed by this preflight because provider-specific market closures must be configured separately.","A PASS confirms declared metadata and structural checks; it does not prove feed equivalence to a broker or execution realism."],
      replayEnabled:false
    };
  }
  const api={version:"1.1",mode:"HISTORICAL DATA PREFLIGHT ONLY",validate};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(root)root.GoldGuardHistoricalDataGate=api;
})(typeof globalThis!=="undefined"?globalThis:this);
