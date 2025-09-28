import { describe, it, expect, beforeEach } from "vitest";
import { buffCV, stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_MODEL_HASH = 101;
const ERR_INVALID_METADATA = 102;
const ERR_INVALID_DATA_REFERENCE = 103;
const ERR_INVALID_REGION = 104;
const ERR_INVALID_TIMEFRAME = 105;
const ERR_MODEL_ALREADY_EXISTS = 106;
const ERR_MODEL_NOT_FOUND = 107;
const ERR_INVALID_EPIDEMIC_TYPE = 110;
const ERR_INVALID_CONFIDENCE_LEVEL = 111;
const ERR_INVALID_PREDICTION_TYPE = 115;
const ERR_INVALID_ACCURACY_THRESHOLD = 116;
const ERR_INVALID_STAKE_REQUIREMENT = 117;
const ERR_INVALID_DESCRIPTION = 118;
const ERR_INVALID_VERSION = 119;
const ERR_MAX_MODELS_EXCEEDED = 114;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_AUTHORITY_NOT_VERIFIED = 109;

interface Model {
  owner: string;
  modelHash: Uint8Array;
  metadata: string;
  dataReference: Uint8Array;
  timestamp: number;
  region: string;
  timeframe: number;
  epidemicType: string;
  confidenceLevel: number;
  predictionType: string;
  accuracyThreshold: number;
  stakeRequirement: number;
  description: string;
  version: number;
  status: boolean;
}

interface ModelUpdate {
  updateMetadata: string;
  updateTimestamp: number;
  updater: string;
  updateVersion: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ModelSubmissionMock {
  state: {
    nextModelId: number;
    maxModels: number;
    submissionFee: number;
    authorityContract: string | null;
    models: Map<number, Model>;
    modelUpdates: Map<number, ModelUpdate>;
    modelsByHash: Map<string, number>;
  } = {
    nextModelId: 0,
    maxModels: 10000,
    submissionFee: 500,
    authorityContract: null,
    models: new Map(),
    modelUpdates: new Map(),
    modelsByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextModelId: 0,
      maxModels: 10000,
      submissionFee: 500,
      authorityContract: null,
      models: new Map(),
      modelUpdates: new Map(),
      modelsByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  submitModel(
    modelHash: Uint8Array,
    metadata: string,
    dataReference: Uint8Array,
    region: string,
    timeframe: number,
    epidemicType: string,
    confidenceLevel: number,
    predictionType: string,
    accuracyThreshold: number,
    stakeRequirement: number,
    description: string,
    version: number
  ): Result<number> {
    if (this.state.nextModelId >= this.state.maxModels) return { ok: false, value: ERR_MAX_MODELS_EXCEEDED };
    if (modelHash.length !== 32) return { ok: false, value: ERR_INVALID_MODEL_HASH };
    if (!metadata || metadata.length > 256) return { ok: false, value: ERR_INVALID_METADATA };
    if (dataReference.length !== 32) return { ok: false, value: ERR_INVALID_DATA_REFERENCE };
    if (!region || region.length > 100) return { ok: false, value: ERR_INVALID_REGION };
    if (timeframe <= 0) return { ok: false, value: ERR_INVALID_TIMEFRAME };
    if (!["viral", "bacterial", "pandemic"].includes(epidemicType)) return { ok: false, value: ERR_INVALID_EPIDEMIC_TYPE };
    if (confidenceLevel < 0 || confidenceLevel > 100) return { ok: false, value: ERR_INVALID_CONFIDENCE_LEVEL };
    if (!["outbreak", "spread", "mortality"].includes(predictionType)) return { ok: false, value: ERR_INVALID_PREDICTION_TYPE };
    if (accuracyThreshold < 0 || accuracyThreshold > 100) return { ok: false, value: ERR_INVALID_ACCURACY_THRESHOLD };
    if (stakeRequirement < 0) return { ok: false, value: ERR_INVALID_STAKE_REQUIREMENT };
    if (!description || description.length > 512) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (version <= 0) return { ok: false, value: ERR_INVALID_VERSION };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const hashKey = modelHash.toString();
    if (this.state.modelsByHash.has(hashKey)) return { ok: false, value: ERR_MODEL_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextModelId;
    const model: Model = {
      owner: this.caller,
      modelHash,
      metadata,
      dataReference,
      timestamp: this.blockHeight,
      region,
      timeframe,
      epidemicType,
      confidenceLevel,
      predictionType,
      accuracyThreshold,
      stakeRequirement,
      description,
      version,
      status: true,
    };
    this.state.models.set(id, model);
    this.state.modelsByHash.set(hashKey, id);
    this.state.nextModelId++;
    return { ok: true, value: id };
  }

  getModel(id: number): Model | null {
    return this.state.models.get(id) || null;
  }

  updateModel(id: number, updateMetadata: string, updateVersion: number): Result<boolean> {
    const model = this.state.models.get(id);
    if (!model) return { ok: false, value: false };
    if (model.owner !== this.caller) return { ok: false, value: false };
    if (!updateMetadata || updateMetadata.length > 256) return { ok: false, value: false };
    if (updateVersion <= 0) return { ok: false, value: false };

    const updated: Model = {
      ...model,
      metadata: updateMetadata,
      timestamp: this.blockHeight,
      version: updateVersion,
    };
    this.state.models.set(id, updated);
    this.state.modelUpdates.set(id, {
      updateMetadata,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      updateVersion,
    });
    return { ok: true, value: true };
  }

  getModelCount(): Result<number> {
    return { ok: true, value: this.state.nextModelId };
  }

  checkModelExistence(modelHash: Uint8Array): Result<boolean> {
    return { ok: true, value: this.state.modelsByHash.has(modelHash.toString()) };
  }
}

describe("ModelSubmission", () => {
  let contract: ModelSubmissionMock;

  beforeEach(() => {
    contract = new ModelSubmissionMock();
    contract.reset();
  });

  it("submits a model successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const model = contract.getModel(0);
    expect(model?.metadata).toBe("Model Meta");
    expect(model?.region).toBe("RegionX");
    expect(model?.timeframe).toBe(30);
    expect(model?.epidemicType).toBe("viral");
    expect(model?.confidenceLevel).toBe(80);
    expect(model?.predictionType).toBe("outbreak");
    expect(model?.accuracyThreshold).toBe(70);
    expect(model?.stakeRequirement).toBe(100);
    expect(model?.description).toBe("Detailed desc");
    expect(model?.version).toBe(1);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate model hashes", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    const result = contract.submitModel(
      modelHash,
      "Another Meta",
      dataReference,
      "RegionY",
      60,
      "bacterial",
      90,
      "spread",
      80,
      200,
      "Another desc",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MODEL_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects model submission without authority contract", () => {
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid model hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(31).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_MODEL_HASH);
  });

  it("rejects invalid metadata", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_METADATA);
  });

  it("rejects invalid epidemic type", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "invalid",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EPIDEMIC_TYPE);
  });

  it("updates a model successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash,
      "Old Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    const result = contract.updateModel(0, "New Meta", 2);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const model = contract.getModel(0);
    expect(model?.metadata).toBe("New Meta");
    expect(model?.version).toBe(2);
    const update = contract.state.modelUpdates.get(0);
    expect(update?.updateMetadata).toBe("New Meta");
    expect(update?.updateVersion).toBe(2);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent model", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateModel(99, "New Meta", 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-owner", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateModel(0, "New Meta", 2);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets submission fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(1000);
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without authority contract", () => {
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct model count", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash1 = new Uint8Array(32).fill(1);
    const dataReference1 = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash1,
      "Model1 Meta",
      dataReference1,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Desc1",
      1
    );
    const modelHash2 = new Uint8Array(32).fill(3);
    const dataReference2 = new Uint8Array(32).fill(4);
    contract.submitModel(
      modelHash2,
      "Model2 Meta",
      dataReference2,
      "RegionY",
      60,
      "bacterial",
      90,
      "spread",
      80,
      200,
      "Desc2",
      2
    );
    const result = contract.getModelCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks model existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    const result = contract.checkModelExistence(modelHash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const fakeHash = new Uint8Array(32).fill(3);
    const result2 = contract.checkModelExistence(fakeHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects model submission with invalid timeframe", () => {
    contract.setAuthorityContract("ST2TEST");
    const modelHash = new Uint8Array(32).fill(1);
    const dataReference = new Uint8Array(32).fill(2);
    const result = contract.submitModel(
      modelHash,
      "Model Meta",
      dataReference,
      "RegionX",
      0,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Detailed desc",
      1
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_TIMEFRAME);
  });

  it("rejects model submission with max models exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxModels = 1;
    const modelHash1 = new Uint8Array(32).fill(1);
    const dataReference1 = new Uint8Array(32).fill(2);
    contract.submitModel(
      modelHash1,
      "Model1 Meta",
      dataReference1,
      "RegionX",
      30,
      "viral",
      80,
      "outbreak",
      70,
      100,
      "Desc1",
      1
    );
    const modelHash2 = new Uint8Array(32).fill(3);
    const dataReference2 = new Uint8Array(32).fill(4);
    const result = contract.submitModel(
      modelHash2,
      "Model2 Meta",
      dataReference2,
      "RegionY",
      60,
      "bacterial",
      90,
      "spread",
      80,
      200,
      "Desc2",
      2
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_MODELS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});