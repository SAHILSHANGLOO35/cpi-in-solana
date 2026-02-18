import { test } from "node:test";
import assert from "node:assert/strict";
import { LiteSVM } from "litesvm";
import {
  PublicKey,
  Transaction,
  SystemProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  TransactionInstruction,
} from "@solana/web3.js";

test("one transfer", () => {
  const svm = new LiteSVM();
  const contractPubkey = PublicKey.unique();

  // Loading our contract to the local SVM - Solana Virtual Machine
  svm.addProgramFromFile(contractPubkey, "../target/build/double-sol.so");

  // Creating a wallet - Because every transaction must be signed by someone
  const payer = new Keypair();

  // Airdropping 1 SOL, cz on real chain creating accounts costs SOL
  svm.airdrop(payer.publicKey, BigInt(LAMPORTS_PER_SOL));

  // Creating Data Account to store our program's data (4 Bytes in our case)
  const dataAccount = new Keypair();

  // Getting the latest Blockhash - to prevent replay attacks
  const blockhash = svm.latestBlockhash();

  const ixs = [
    SystemProgram.createAccount({
      // payer will pay for this account
      fromPubkey: payer.publicKey,
      // The account being created i.e. data account here
      newAccountPubkey: dataAccount.publicKey,
      // Lamports needed for storing 4 Bytes of data
      lamports: Number(svm.minimumBalanceForRentExemption(BigInt(4))),
      // This new account stores 4 Bytes of data
      space: 4,
      // This makes our program the owner of this new data account being created here. Only the program can modify account data.
      programId: contractPubkey,
    }),
  ];

  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.add(...ixs);
  tx.sign(payer, dataAccount);
  // Transaction executes on local blockchain
  svm.sendTransaction(tx);
  const balanceAfter = svm.getBalance(dataAccount.publicKey);
  assert.strictEqual(
    balanceAfter,
    svm.minimumBalanceForRentExemption(BigInt(4)),
  );
  svm.expireBlockhash();

  // Second part - Calling our Program/Smart contract

  function doubleCounter() {
    const blockhash = svm.latestBlockhash();

    const ix2 = [
      new TransactionInstruction({
        // This means: Pass this account to our program/smart contract
        keys: [
          {
            pubkey: dataAccount.publicKey,
            isSigner: false,
            isWritable: true,
          },
        ],
        // This means call this following program
        programId: contractPubkey,
        // Instruaction Data, currently empty
        data: Buffer.from(""),
      }),
    ];

    const tx2 = new Transaction();
    tx2.recentBlockhash = blockhash;
    tx2.add(...ix2);
    tx2.sign(payer);
    svm.sendTransaction(tx2);
    svm.expireBlockhash();
  }

  doubleCounter();
  doubleCounter();
  doubleCounter();
  const newDataAcc2 = svm.getAccount(dataAccount.publicKey);
  const data = newDataAcc2?.data!;
  const valueInInt = new DataView(data.buffer).getUint32(0, true);
  console.log(valueInInt);
  assert.strictEqual(valueInInt, 4);
});
