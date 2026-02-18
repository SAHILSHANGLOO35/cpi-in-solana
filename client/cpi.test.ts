import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import test from "node:test";
import assert from "node:assert";
import { LiteSVM } from "litesvm";

test("CPI works as expected", () => {
  let svm = new LiteSVM();

  let doubleContract = PublicKey.unique();
  let cpiContract = PublicKey.unique();

  svm.addProgramFromFile(doubleContract, "../target/build/double-sol.so");
  svm.addProgramFromFile(cpiContract, "./proxy-contract.so");

  let userAcc = new Keypair();
  svm.airdrop(userAcc.publicKey, BigInt(1000_000_000));

  let dataAcc = new Keypair();

  createDataAccOnChain(svm, dataAcc, userAcc, doubleContract);

  let blockhash = svm.latestBlockhash();

  let ixs = new TransactionInstruction({
    keys: [
      { pubkey: dataAcc.publicKey, isSigner: true, isWritable: true },
      { pubkey: doubleContract, isSigner: false, isWritable: false },
    ],
    programId: cpiContract,
    data: Buffer.from(""),
  });

  let tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.add(ixs);
  tx.feePayer = userAcc.publicKey;
  tx.sign(userAcc, dataAcc);
  svm.sendTransaction(tx);
  svm.expireBlockhash();

  const dataAccData = svm.getAccount(dataAcc.publicKey);
  if (!dataAccData?.data) return;
  const value = new DataView(dataAccData?.data.buffer).getUint32(0, true);
  assert.strictEqual(value, 1);
});

function createDataAccOnChain(
  svm: LiteSVM,
  dataAcc: Keypair,
  userAcc: Keypair,
  doubleContract: PublicKey,
) {
  const blockhash = svm.latestBlockhash();
  const ixs = [
    SystemProgram.createAccount({
      fromPubkey: userAcc.publicKey,
      newAccountPubkey: dataAcc.publicKey,
      lamports: Number(svm.minimumBalanceForRentExemption(BigInt(4))),
      space: 4,
      programId: doubleContract,
    }),
  ];
  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.add(...ixs);
  tx.sign(userAcc, dataAcc);
  svm.sendTransaction(tx);
  svm.expireBlockhash();
}
